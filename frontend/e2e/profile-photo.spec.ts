import path from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import { deleteAccount } from "./helpers";

// A new person adds a profile photo, sees it in the account menu, and removes it. The
// account is deleted afterwards, so a run against production leaves nothing behind.

const PASSWORD = "correct horse battery staple";
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function accessibilityProblems(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return results.violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes
        .slice(0, 3)
        .map((n) => n.target.join(" "))
        .join("\n  ")}`,
  );
}

test("a profile photo can be added, seen in the account menu, and removed", async ({
  page,
}) => {
  const email = `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
  await page.goto("/register");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  try {
    await page.getByRole("button", { name: "Skip all" }).click();
    await expect(page).toHaveURL(/\/home$/);
    await page.goto("/settings");
    const menu = page.getByRole("button", { name: "Account menu" });
    await expect(menu).toHaveText("E");
    await expect(menu.locator("img")).toHaveCount(0);

    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Add photo" }).click();
    await (
      await chooser
    ).setFiles(path.join(__dirname, "fixtures", "navy-shirt.png"));
    const dialog = page.getByRole("dialog", { name: "Crop your photo" });
    const frame = dialog.getByRole("group", { name: "Photo to crop" });
    await expect(frame).toBeFocused();
    await expect(dialog.getByRole("slider", { name: "Zoom" })).toBeEnabled();
    expect(await accessibilityProblems(page)).toEqual([]);
    await frame.press("+");
    await expect(dialog.getByRole("slider", { name: "Zoom" })).toHaveAttribute(
      "aria-valuenow",
      "1.25",
    );
    await frame.press("Enter");
    await expect(page.getByText("Photo saved")).toBeVisible();
    await expect(dialog).toBeHidden();

    // The 512 px photo in Settings and the 128 px one in the account menu, both loaded.
    const photo = page.getByRole("img", { name: "Your profile photo" });
    await expect(photo).toHaveAttribute(
      "src",
      /^\/api\/v1\/profile\/photo\/[0-9a-f-]{36}\/512$/,
    );
    await expect
      .poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBe(512);
    const small = menu.locator("img");
    await expect(small).toHaveAttribute(
      "src",
      /^\/api\/v1\/profile\/photo\/[0-9a-f-]{36}\/128$/,
    );
    await expect
      .poll(() => small.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBe(128);
    expect(await accessibilityProblems(page)).toEqual([]);

    await page.getByRole("button", { name: "Remove photo" }).click();
    await page
      .getByRole("dialog", { name: "Remove your profile photo?" })
      .getByRole("button", { name: "Remove photo" })
      .click();
    await expect(page.getByText("Photo removed")).toBeVisible();
    await expect(photo).toHaveCount(0);
    await expect(menu.locator("img")).toHaveCount(0);
    await expect(menu).toHaveText("E");
    await expect(page.getByRole("button", { name: "Add photo" })).toBeFocused();
  } finally {
    await deleteAccount(page);
  }
});
