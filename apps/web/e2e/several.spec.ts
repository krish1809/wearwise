import path from "node:path";

import { expect, test } from "@playwright/test";

import { deleteAccount, startDemo } from "./helpers";

// Next keeps a page that was left and shows it again as it was. The photos of a half-finished
// list should be there on coming back, but never for the next person to log in.
test("a half-finished list survives leaving the page, not logging out", async ({
  page,
}, testInfo) => {
  // Demo accounts and sign-ups are limited per hour, and phones share this code.
  test.skip(testInfo.project.name !== "desktop", "One browser is enough.");
  const shirt = path.join(__dirname, "fixtures", "navy-shirt.png");
  const pieces = page.getByRole("group", { name: /^Piece/ });
  const openList = async () => {
    await page.goto("/wardrobe");
    await page.getByRole("link", { name: "Add several" }).click();
    await expect(
      page.getByRole("heading", { name: "Add several items" }),
    ).toBeVisible();
  };
  await startDemo(page);
  await openList();
  await page.locator("input[type=file]").first().setInputFiles([shirt, shirt]);
  await expect(pieces).toHaveCount(2);

  await page.getByRole("link", { name: "Wardrobe" }).first().click();
  await expect(page).toHaveURL(/\/wardrobe$/);
  await page.goBack();
  await expect(page.getByText(/^2 items on the list/)).toBeVisible({
    timeout: 30_000,
  });

  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/$/);
  // Through the page's own links: loading an address afresh would clear everything anyway.
  await page.locator('a[href="/register"]').first().click();
  await page
    .getByLabel("Email")
    .fill(`e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`);
  await page.getByLabel("Password").fill("correct horse battery staple");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("button", { name: "Skip all" }).click();
  await expect(page).toHaveURL(/\/home$/);
  await page.getByRole("link", { name: "Wardrobe" }).first().click();
  await page.getByRole("link", { name: "Add several" }).click();
  await expect(page.getByText("Choose photos")).toBeVisible();
  await expect(pieces).toHaveCount(0);
  await deleteAccount(page);
});
