import { type APIResponse, type Page, expect } from "@playwright/test";

const HEADERS = { "X-Requested-With": "e2e" };

/**
 * A request to the API as the logged-in page. The access token lasts 15 minutes (less in some
 * local runs), so an expired one is renewed first, as the app does.
 */
export async function callApi(
  page: Page,
  method: "GET" | "POST" | "PATCH",
  path: string,
  data?: unknown,
): Promise<APIResponse> {
  const send = () =>
    page.request.fetch(path, { method, headers: HEADERS, data });
  const response = await send();
  if (response.status() !== 401) return response;
  const body = (await response.json()) as { error?: { code?: string } };
  if (body.error?.code !== "token_expired") return response;
  await page.request.post("/api/v1/auth/refresh", { headers: HEADERS });
  return send();
}

/** A fresh demo wardrobe, logged in, through the landing page's button. */
export async function startDemo(
  page: Page,
  section: "menswear" | "womenswear" = "menswear",
): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await page.getByRole("menuitem", { name: `A ${section} wardrobe` }).click();
  await expect(page).toHaveURL(/\/home$/);
}

/** Delete the account the page is logged in as, so tests leave nothing behind. */
export async function deleteAccount(page: Page): Promise<void> {
  const me = await callApi(page, "GET", "/api/v1/auth/me");
  if (!me.ok()) return;
  const { email } = (await me.json()) as { email: string };
  const deleted = await callApi(page, "POST", "/api/v1/account/delete", {
    confirm_email: email,
  });
  expect(deleted.status()).toBe(204);
}
