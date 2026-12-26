/**
 * The app's API client: the shared typed client (`@wearwise/api-client`) with the app's own
 * fetch. That fetch adds the app's headers and the access token, and when the API answers 401
 * `token_expired` it renews the sign-in once for every request waiting, then sends each
 * request again.
 */
import { createClient } from "@wearwise/api-client";

import {
  appHeaders,
  currentAccessToken,
  endSession,
  REFRESH_PATH,
  renew,
  type Send,
} from "../auth/session";
import { noteLost, noteReached } from "../offline/connection";
import { API_URL } from "./config";

async function errorCode(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.clone().json();
    const code = (body as { error?: { code?: unknown } } | null)?.error?.code;
    return typeof code === "string" ? code : null;
  } catch {
    return null;
  }
}

function withHeaders(request: Request, token: string | null): Request {
  const headers = new Headers(request.headers);
  for (const [name, value] of Object.entries(appHeaders()))
    headers.set(name, value);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return new Request(request, { headers });
}

// What Render answers while the server starts. The API's own answers carry its request id.
const WAKING = new Set([429, 502, 503, 504]);

/** Sends to the network, and notes whether WearWise answered. */
async function sendNoting(send: Send, request: Request): Promise<Response> {
  let response: Response;
  try {
    response = await send(request);
  } catch (error) {
    // Given up on by the app itself says nothing about the connection.
    if (!request.signal.aborted) noteLost();
    throw error;
  }
  if (response.headers.has("x-request-id") || !WAKING.has(response.status)) {
    // The API's own 503, such as its health check without a database, isn't an answer yet.
    if (response.status !== 503) noteReached();
  } else noteLost();
  return response;
}

function isRefresh(request: Request): boolean {
  // React Native's URL doesn't read paths, so compare the text.
  return request.url.split("?")[0].endsWith(REFRESH_PATH);
}

/** Wrap `network` with the app's headers and the shared sign-in renewal. */
export function createAppFetch(
  network: Send = (request) => globalThis.fetch(request),
): Send {
  const inner: Send = (request) => sendNoting(network, request);
  return async (request) => {
    // Copied before sending, because sending uses up the body.
    const retry = isRefresh(request) ? null : request.clone();
    const sentWith = currentAccessToken();
    const response = await inner(withHeaders(request, sentWith));
    if (response.status !== 401 || !retry) return response;

    const code = await errorCode(response);
    // A broken token, or an account that no longer exists (deleted on another phone).
    if (
      code === "token_invalid" ||
      (code === "not_authenticated" && sentWith !== null)
    ) {
      await endSession();
      return response;
    }
    // Expired, or not sent yet since the app started with a stored sign-in.
    const renewable =
      code === "token_expired" ||
      (code === "not_authenticated" && sentWith === null);
    if (!renewable) return response;

    // Another request may have renewed the sign-in while this one was on its way.
    const now = currentAccessToken();
    const outcome =
      now !== null && now !== sentWith ? "renewed" : await renew(inner);
    if (outcome === "renewed")
      return inner(withHeaders(retry, currentAccessToken()));
    // The renewal has told the listeners.
    if (outcome === "signed-out") return response;
    // A network failure, not a signed-out person: the screen says it couldn't reach WearWise.
    throw new TypeError("Couldn't reach WearWise to renew the sign-in.");
  };
}

export const api = createClient(API_URL, { fetch: createAppFetch() });
