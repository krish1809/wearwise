import { act, renderHook } from "@testing-library/react-native";
import { Image } from "expo-image";

import { createAppFetch } from "../api/client";
import { photoSource, usePhotoSource } from "../api/photos";
import { refreshStore } from "../auth/refreshStore";
import {
  currentAccessToken,
  endSession,
  onSignedOut,
  REFRESH_PATH,
  resetSession,
  startSession,
} from "../auth/session";

const API = "https://api.wearwiseweb.me";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "x-request-id": "test" },
  });
}

const expired = () =>
  json(401, { error: { code: "token_expired", message: "Renew" } });

const renewed = () =>
  json(200, {
    access_token: "new-access",
    refresh_token: "new-refresh",
    access_expires_in: 900,
    token_type: "bearer",
  });

const isRefresh = (request: Request) => request.url.endsWith(REFRESH_PATH);

beforeEach(async () => {
  resetSession();
  await refreshStore.clear();
});

test("five requests that find the token expired share one refresh", async () => {
  await startSession({
    access_token: "old-access",
    refresh_token: "old-refresh",
  });
  let refreshes = 0;
  const network = jest.fn(async (request: Request) => {
    if (isRefresh(request)) {
      refreshes += 1;
      expect(await request.json()).toEqual({ refresh_token: "old-refresh" });
      await new Promise((resolve) => setTimeout(resolve, 10));
      return renewed();
    }
    return request.headers.get("Authorization") === "Bearer new-access"
      ? json(200, { ok: true })
      : expired();
  });
  const send = createAppFetch(network);

  const responses = await Promise.all(
    [1, 2, 3, 4, 5].map((n) => send(new Request(`${API}/api/v1/items/${n}`))),
  );

  expect(responses.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
  expect(refreshes).toBe(1);
  expect(currentAccessToken()).toBe("new-access");
  expect(await refreshStore.get()).toBe("new-refresh");
});

test("a refused refresh signs the phone out", async () => {
  await startSession({
    access_token: "old-access",
    refresh_token: "reused-refresh",
  });
  const signedOut = jest.fn();
  onSignedOut(signedOut);
  const send = createAppFetch(async (request) =>
    isRefresh(request)
      ? json(401, {
          error: { code: "refresh_failed", message: "Log in again" },
        })
      : expired(),
  );

  const response = await send(new Request(`${API}/api/v1/items`));

  expect(response.status).toBe(401);
  expect(signedOut).toHaveBeenCalledTimes(1);
  expect(currentAccessToken()).toBeNull();
  expect(await refreshStore.get()).toBeNull();
});

test("a refresh that can't reach the API keeps the sign-in", async () => {
  await startSession({ access_token: "old-access", refresh_token: "kept" });
  const signedOut = jest.fn();
  onSignedOut(signedOut);
  const send = createAppFetch(async (request) => {
    if (isRefresh(request)) throw new TypeError("Network request failed");
    return expired();
  });

  await expect(send(new Request(`${API}/api/v1/items`))).rejects.toThrow(
    "Couldn't reach WearWise",
  );
  expect(signedOut).not.toHaveBeenCalled();
  expect(await refreshStore.get()).toBe("kept");
});

test("after a restart, the stored sign-in is renewed on the first request", async () => {
  await refreshStore.set("stored-refresh");
  const network = jest.fn(async (request: Request) => {
    if (isRefresh(request)) return renewed();
    return request.headers.get("Authorization") === "Bearer new-access"
      ? json(200, { ok: true })
      : json(401, { error: { code: "not_authenticated", message: "Log in" } });
  });

  const response = await createAppFetch(network)(
    new Request(`${API}/api/v1/auth/me`),
  );

  expect(response.status).toBe(200);
  expect(network).toHaveBeenCalledTimes(3);
});

test("every request carries the app's headers and the access token", async () => {
  await startSession({ access_token: "access", refresh_token: "refresh" });
  const network = jest.fn(async (_request: Request) => json(200, {}));

  await createAppFetch(network)(
    new Request(`${API}/api/v1/items`, { method: "POST", body: "{}" }),
  );

  const sent = network.mock.calls[0][0];
  expect(sent.headers.get("Authorization")).toBe("Bearer access");
  expect(sent.headers.get("X-Requested-With")).toBe("fetch");
  expect(sent.headers.get("X-App-Platform")).toBe("ios");
  expect(sent.headers.get("X-App-Version")).toMatch(/^\d+\.\d+\.\d+$/);
});

test("a photo is fetched with the sign-in", async () => {
  await startSession({ access_token: "access", refresh_token: "refresh" });
  expect(photoSource("abc", "thumb")).toEqual({
    uri: `${API}/api/v1/photos/abc/thumb`,
    headers: { Authorization: "Bearer access" },
    cacheKey: "photo-abc-thumb",
  });
});

test("a refresh that finishes after a sign-out doesn't sign the phone back in", async () => {
  await startSession({ access_token: "old-access", refresh_token: "old" });
  let answerRefresh: (response: Response) => void = () => {};
  const send = createAppFetch((request) =>
    isRefresh(request)
      ? new Promise<Response>((resolve) => (answerRefresh = resolve))
      : Promise.resolve(expired()),
  );

  const pending = send(new Request(`${API}/api/v1/items`));
  await new Promise((resolve) => setTimeout(resolve, 0));
  await endSession();
  answerRefresh(renewed());
  const response = await pending;

  expect(response.status).toBe(401);
  expect(currentAccessToken()).toBeNull();
  expect(await refreshStore.get()).toBeNull();
});

test("a request that finds the token expired after a refresh retries without another", async () => {
  await startSession({ access_token: "old-access", refresh_token: "old" });
  let answerFirst: (response: Response) => void = () => {};
  let refreshes = 0;
  const network = jest.fn((request: Request) => {
    if (isRefresh(request)) {
      refreshes += 1;
      return Promise.resolve(renewed());
    }
    const auth = request.headers.get("Authorization");
    if (auth === "Bearer new-access")
      return Promise.resolve(json(200, { ok: true }));
    if (request.url.endsWith("/slow"))
      return new Promise<Response>((resolve) => (answerFirst = resolve));
    return Promise.resolve(expired());
  });
  const send = createAppFetch(network);

  const slow = send(new Request(`${API}/api/v1/slow`));
  await send(new Request(`${API}/api/v1/fast`));
  answerFirst(expired());

  expect((await slow).status).toBe(200);
  expect(refreshes).toBe(1);
});

test("a retried request still has its body", async () => {
  await startSession({ access_token: "old-access", refresh_token: "old" });
  const bodies: string[] = [];
  const send = createAppFetch(async (request) => {
    if (isRefresh(request)) return renewed();
    bodies.push(await request.text());
    return request.headers.get("Authorization") === "Bearer new-access"
      ? json(200, {})
      : expired();
  });

  await send(
    new Request(`${API}/api/v1/items`, {
      method: "POST",
      body: '{"name":"Shirt"}',
    }),
  );

  expect(bodies).toEqual(['{"name":"Shirt"}', '{"name":"Shirt"}']);
});

test("an account that no longer exists signs the phone out", async () => {
  await startSession({ access_token: "access", refresh_token: "refresh" });
  const signedOut = jest.fn();
  onSignedOut(signedOut);
  const send = createAppFetch(async () =>
    json(401, { error: { code: "not_authenticated", message: "Log in" } }),
  );

  await send(new Request(`${API}/api/v1/items`));

  expect(signedOut).toHaveBeenCalledTimes(1);
  expect(await refreshStore.get()).toBeNull();
});

test("a locked phone that can't read its sign-in keeps it for later", async () => {
  await startSession({ access_token: "old-access", refresh_token: "kept" });
  const signedOut = jest.fn();
  onSignedOut(signedOut);
  const read = jest
    .spyOn(refreshStore, "get")
    .mockRejectedValueOnce(new Error("Keychain locked"));
  const send = createAppFetch(async () => expired());

  await expect(send(new Request(`${API}/api/v1/items`))).rejects.toThrow(
    "Couldn't reach WearWise",
  );
  expect(signedOut).not.toHaveBeenCalled();
  read.mockRestore();
  expect(await refreshStore.get()).toBe("kept");
});

test("signing out clears cached photos", async () => {
  const disk = jest.spyOn(Image, "clearDiskCache").mockResolvedValue(true);
  const memory = jest.spyOn(Image, "clearMemoryCache").mockResolvedValue(true);
  await startSession({ access_token: "access", refresh_token: "refresh" });
  await endSession();
  expect(disk).toHaveBeenCalled();
  expect(memory).toHaveBeenCalled();
  disk.mockRestore();
  memory.mockRestore();
});

test("a photo on screen follows a renewed token", async () => {
  await startSession({ access_token: "first", refresh_token: "refresh" });
  const { result } = await renderHook(() => usePhotoSource("abc", "full"));
  expect(result.current.headers).toEqual({ Authorization: "Bearer first" });

  await act(async () => {
    await startSession({ access_token: "second", refresh_token: "refresh" });
  });

  expect(result.current.headers).toEqual({ Authorization: "Bearer second" });
});
