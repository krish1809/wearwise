/**
 * Who is signed in on this phone (D70). The API gives the app an access token, which lasts 15
 * minutes and is kept only in memory, and a refresh token, kept in secure storage. When the
 * access token expires, the refresh token is swapped for new ones (`POST /auth/app/refresh`),
 * once for every request waiting on it. When the swap is refused, the phone is signed out:
 * the stored token is deleted and listeners hear, so the app can show the sign-in screen.
 */
import { API_URL, APP_VERSION, PLATFORM } from "../api/config";
import { refreshStore } from "./refreshStore";

export type Send = (request: Request) => Promise<Response>;

export type Tokens = { access_token: string; refresh_token: string };

// How a refresh went: signed in again, signed out (the API said so, or there was nothing to
// refresh), or the API couldn't be reached to ask.
export type Outcome = "renewed" | "signed-out" | "unreachable";

export const REFRESH_PATH = "/api/v1/auth/app/refresh";

let accessToken: string | null = null;
let refreshing: Promise<Outcome> | null = null;
const listeners = new Set<() => void>();

/** The headers every request from the app carries. */
export function appHeaders(): Record<string, string> {
  return {
    // The API refuses a request that changes data without it.
    "X-Requested-With": "fetch",
    "X-App-Platform": PLATFORM,
    "X-App-Version": APP_VERSION,
  };
}

/** The access token to send now, if there is one. */
export function currentAccessToken(): string | null {
  return accessToken;
}

/** Keep the tokens from a sign-in: the access token in memory, the refresh token stored. */
export async function startSession(tokens: Tokens): Promise<void> {
  accessToken = tokens.access_token;
  await refreshStore.set(tokens.refresh_token);
}

/** Whether this phone has a stored sign-in to resume. */
export async function hasStoredSession(): Promise<boolean> {
  return (await refreshStore.get()) !== null;
}

/** Hear when this phone turns out to be signed out. Returns a function that stops it. */
export function onSignedOut(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Forget the sign-in on this phone, and tell listeners. */
export async function endSession(): Promise<void> {
  accessToken = null;
  await refreshStore.clear();
  for (const listener of listeners) listener();
}

async function refreshWith(send: Send): Promise<Outcome> {
  const token = await refreshStore.get();
  if (!token) {
    await endSession();
    return "signed-out";
  }
  let response: Response;
  try {
    response = await send(
      new Request(`${API_URL}${REFRESH_PATH}`, {
        method: "POST",
        headers: { ...appHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: token }),
      }),
    );
  } catch {
    return "unreachable";
  }
  if (response.ok) {
    const body = (await response.json()) as Tokens;
    await startSession(body);
    return "renewed";
  }
  // 401 `refresh_failed`: the token was replaced, signed out, or reused. Log in again.
  if (response.status === 401) {
    await endSession();
    return "signed-out";
  }
  return "unreachable";
}

/** Swap the refresh token for new tokens. Every caller waiting at the same time shares one. */
export function renew(send: Send): Promise<Outcome> {
  refreshing ??= refreshWith(send).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** Forget everything in memory. For tests. */
export function resetSession(): void {
  accessToken = null;
  refreshing = null;
  listeners.clear();
}
