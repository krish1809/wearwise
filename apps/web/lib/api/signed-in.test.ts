import { afterEach, expect, it, vi } from "vitest";

import {
  createSignedInFetch,
  onSignedOut,
  refreshSignIn,
  resetSignIn,
} from "@/lib/api/signed-in";

const SITE = "http://localhost:3000";

function apiError(status: number, code: string): Response {
  return Response.json({ error: { code, message: code } }, { status });
}

/**
 * A pretend API whose access token has expired: requests get 401 `token_expired` until a
 * refresh answers `refreshStatus`, and 200 (echoing the body) after a successful one.
 */
function expiredApi(refreshStatus = 204) {
  let renewed = false;
  const calls: string[] = [];
  const inner = vi.fn(async (request: Request) => {
    const path = new URL(request.url).pathname;
    calls.push(`${request.method} ${path}`);
    if (path === "/api/v1/auth/refresh") {
      if (refreshStatus !== 204) return apiError(401, "refresh_failed");
      renewed = true;
      return new Response(null, { status: 204 });
    }
    if (!renewed) return apiError(401, "token_expired");
    return Response.json({ path, body: await request.text() });
  });
  return { fetch: createSignedInFetch(inner), calls };
}

afterEach(() => {
  resetSignIn();
});

it("refreshes once for every request whose token expired, then sends each again", async () => {
  const api = expiredApi();

  const [items, saved] = await Promise.all([
    api.fetch(new Request(`${SITE}/api/v1/items`)),
    api.fetch(
      new Request(`${SITE}/api/v1/items`, {
        method: "POST",
        body: JSON.stringify({ name: "Blue shirt" }),
      }),
    ),
  ]);

  expect([items.status, saved.status]).toEqual([200, 200]);
  expect(api.calls.filter((call) => call.includes("refresh"))).toEqual([
    "POST /api/v1/auth/refresh",
  ]);
  // The body is sent again whole.
  expect((await saved.json()).body).toBe('{"name":"Blue shirt"}');
});

it("tells the page when the refresh fails, and sends nothing again", async () => {
  const api = expiredApi(401);
  const listener = vi.fn();
  onSignedOut(listener);

  const response = await api.fetch(new Request(`${SITE}/api/v1/items`));

  expect(response.status).toBe(401);
  expect(listener).toHaveBeenCalledTimes(1);
  expect(api.calls).toEqual(["GET /api/v1/items", "POST /api/v1/auth/refresh"]);
});

it("doesn't refresh a token the API didn't accept, and says nobody is signed in", async () => {
  const inner = vi.fn(async () => apiError(401, "token_invalid"));
  const listener = vi.fn();
  onSignedOut(listener);

  const response = await createSignedInFetch(inner)(
    new Request(`${SITE}/api/v1/items`),
  );

  expect(response.status).toBe(401);
  expect(inner).toHaveBeenCalledTimes(1);
  expect(listener).toHaveBeenCalledTimes(1);
});

it("leaves other 401s, such as a wrong password, to the page", async () => {
  const inner = vi.fn(async () => apiError(401, "invalid_credentials"));
  const listener = vi.fn();
  onSignedOut(listener);

  const response = await createSignedInFetch(inner)(
    new Request(`${SITE}/api/v1/auth/login`, { method: "POST", body: "{}" }),
  );

  expect(response.status).toBe(401);
  expect(inner).toHaveBeenCalledTimes(1);
  expect(listener).not.toHaveBeenCalled();
});

it("counts a refresh from a moment ago, so a request sent before it needs no other", async () => {
  const api = expiredApi();
  await api.fetch(new Request(`${SITE}/api/v1/items`));

  expect(await refreshSignIn()).toBe(true);

  expect(api.calls.filter((call) => call.includes("refresh"))).toHaveLength(1);
});

it("treats a refresh that couldn't reach the API as a network failure, not a log-out", async () => {
  const listener = vi.fn();
  onSignedOut(listener);
  const inner = vi.fn(async (request: Request) => {
    if (request.url.endsWith("/api/v1/auth/refresh")) {
      throw new TypeError("Failed to fetch");
    }
    return apiError(401, "token_expired");
  });

  const sent = createSignedInFetch(inner)(new Request(`${SITE}/api/v1/items`));

  // So the page shows "Couldn't reach WearWise" instead of sending the person to log in.
  await expect(sent).rejects.toThrow(TypeError);
  expect(listener).not.toHaveBeenCalled();
});

it("treats a server error from the refresh the same way", async () => {
  const listener = vi.fn();
  onSignedOut(listener);
  const inner = vi.fn(async (request: Request) =>
    request.url.endsWith("/api/v1/auth/refresh")
      ? new Response("Bad gateway", { status: 502 })
      : apiError(401, "token_expired"),
  );

  await expect(
    createSignedInFetch(inner)(new Request(`${SITE}/api/v1/items`)),
  ).rejects.toThrow(TypeError);
  expect(listener).not.toHaveBeenCalled();
  expect(await refreshSignIn()).toBe(false);
});

it("says nobody is signed in when the request sent again is refused", async () => {
  const listener = vi.fn();
  onSignedOut(listener);
  let renewed = false;
  const inner = vi.fn(async (request: Request) => {
    if (request.url.endsWith("/api/v1/auth/refresh")) {
      renewed = true;
      return new Response(null, { status: 204 });
    }
    // The account was deleted between the refresh and the second try.
    return apiError(401, renewed ? "not_authenticated" : "token_expired");
  });

  const response = await createSignedInFetch(inner)(
    new Request(`${SITE}/api/v1/items`),
  );

  expect(response.status).toBe(401);
  expect(listener).toHaveBeenCalledTimes(1);
});
