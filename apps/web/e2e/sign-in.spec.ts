import { expect, test } from "@playwright/test";

import { deleteAccount, startDemo } from "./helpers";

// The development sign-in, which local runs and CI turn on (DEV_LOGIN_ENABLED). Production
// never offers it, so a run against production skips this.

test("development sign-in makes an account and starts onboarding", async ({
  page,
}) => {
  const providers = await page.request.get("/api/v1/auth/providers");
  const { dev_login: devLogin } = (await providers.json()) as {
    dev_login: boolean;
  };
  test.skip(!devLogin, "The API doesn't offer the development sign-in.");

  const email = `e2e-dev-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
  await page.goto("/login");
  await page.getByLabel(/sign in as/).fill(email);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

  await expect(page).toHaveURL(/\/onboarding/);
  await deleteAccount(page);
});

test("a logged-out visit to a protected page goes to log in and keeps the page", async ({
  page,
}) => {
  await page.goto("/wardrobe?category=tops");
  await expect(page).toHaveURL(/\/login\?next=%2Fwardrobe%3Fcategory%3Dtops$/);
});

test("logging out ends the sign-in", async ({ page }) => {
  await startDemo(page);
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/$/);

  const me = await page.request.get("/api/v1/auth/me");
  expect(me.status()).toBe(401);
  await page.goto("/home");
  await expect(page).toHaveURL(/\/login\?next=%2Fhome$/);
});

// CI's API issues access tokens that last E2E_ACCESS_TOKEN_SECONDS (60, the shortest the API
// allows), so this waits for one to expire and checks the page still loads signed in.
test("the sign-in outlasts the access token", async ({ page }, testInfo) => {
  const seconds = Number(process.env.E2E_ACCESS_TOKEN_SECONDS);
  test.skip(
    !seconds,
    "Set E2E_ACCESS_TOKEN_SECONDS to the API's token lifetime.",
  );
  test.skip(testInfo.project.name !== "desktop", "One browser is enough.");
  test.setTimeout((seconds + 120) * 1000);

  await startDemo(page);
  await page.waitForTimeout((seconds + 5) * 1000);
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/settings/);
  await expect(
    page.getByRole("button", { name: "Account menu" }),
  ).toBeVisible();
  await deleteAccount(page);
});
