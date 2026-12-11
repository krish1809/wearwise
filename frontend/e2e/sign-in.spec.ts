import { expect, test } from "@playwright/test";

import { deleteAccount } from "./helpers";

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
