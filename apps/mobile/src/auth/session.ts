/**
 * Who is signed in on this phone (D70). The API gives the app an access token, which lasts 15
 * minutes and is kept only in memory, and a refresh token, kept in secure storage. When the
 * access token expires, the refresh token is swapped for new ones (`POST /auth/app/refresh`),
 * once for every request waiting on it. When the swap is refused, the phone is signed out:
 * the stored token is deleted and listeners hear, so the app can show the sign-in screen.
 */
import { Image } from "expo-image";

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
// Goes up with every sign-in and sign-out, so a refresh that finishes after one is thrown away
// instead of signing the phone back in, or into the previous account.
let generation = 0;
const signedOutListeners = new Set<() => void>();
const tokenListeners = new Set<() => void>();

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

function setAccessToken(token: string | null): void {
  accessToken = token;
  for (const listener of tokenListeners) listener();
}

/** Hear when the access token changes (for photos, which carry it). Returns a stop function. */
export function onAccessToken(listener: () => void): () => void {
  tokenListeners.add(listener);
  return () => tokenListeners.delete(listener);
}

async function keep(tokens: Tokens): Promise<void> {
  setAccessToken(tokens.access_token);
  await refreshStore.set(tokens.refresh_token);
}

/** Keep the tokens from a sign-in: the access token in memory, the refresh token stored. */
export async function startSession(tokens: Tokens): Promise<void> {
  generation += 1;
  await keep(tokens);
}

/** Whether this phone has a stored sign-in to resume. */
export async function hasStoredSession(): Promise<boolean> {
  try {
    return (await refreshStore.get()) !== null;
  } catch {
    return false;
  }
}

/** Hear when this phone turns out to be signed out. Returns a function that stops it. */
export function onSignedOut(listener: () => void): () => void {
  signedOutListeners.add(listener);
  return () => signedOutListeners.delete(listener);
}

/** Forget the sign-in on this phone, and tell listeners. */
export async function endSession(): Promise<void> {
  generation += 1;
  setAccessToken(null);
  try {
    // Private photos stay on the phone only while someone is signed in.
    await Promise.all([
      refreshStore.clear(),
      Image.clearMemoryCache(),
      Image.clearDiskCache(),
    ]);
  } finally {
    for (const listener of signedOutListeners) listener();
  }
}

async function refreshWith(send: Send): Promise<Outcome> {
  const started = generation;
  let token: string | null;
  try {
    token = await refreshStore.get();
  } catch {
    // A locked iPhone can't read its Keychain: try again later, still signed in.
    return "unreachable";
  }
  if (!token) {
    await endSession();
    return "signed-out";
  }
  let tokens: Tokens;
  try {
    const response = await send(
      new Request(`${API_URL}${REFRESH_PATH}`, {
        method: "POST",
        headers: { ...appHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: token }),
      }),
    );
    // 401 `refresh_failed`: the token was replaced, signed out, or reused. Log in again.
    if (response.status === 401) {
      if (generation === started) await endSession();
      return "signed-out";
    }
    if (!response.ok) return "unreachable";
    tokens = (await response.json()) as Tokens;
  } catch {
    return "unreachable";
  }
  // Signed out, or into another account, while this refresh was on its way.
  if (generation !== started) return "signed-out";
  // If the new refresh token can't be stored, the access token still works for 15 minutes.
  await keep(tokens).catch(() => undefined);
  return "renewed";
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
  generation = 0;
  signedOutListeners.clear();
  tokenListeners.clear();
}
