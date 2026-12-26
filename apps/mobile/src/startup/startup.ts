/**
 * What the app checks before anything else: that the API is awake (the free server sleeps after
 * 15 quiet minutes and takes up to a minute to start), and that this version still works with
 * it (`/app/config`, D72).
 */
import type { components } from "@wearwise/api-client";

import { API_URL } from "../api/config";
import type { Send } from "../auth/session";

export type AppConfig = components["schemas"]["AppConfigOut"];

// How long the app waits for a sleeping server before saying it couldn't reach WearWise.
export const WAKE_LIMIT_MS = 90_000;
// How long the first answer may take before the app says the server is waking.
export const SLOW_MS = 4_000;

/** True when `version` is older than `minimum`, comparing "1.4.0" part by part. */
export function isOlder(version: string, minimum: string): boolean {
  const parts = (text: string) =>
    text.split(".").map((part) => Number.parseInt(part, 10) || 0);
  const mine = parts(version);
  const theirs = parts(minimum);
  for (let i = 0; i < Math.max(mine.length, theirs.length); i++) {
    const difference = (mine[i] ?? 0) - (theirs[i] ?? 0);
    if (difference !== 0) return difference < 0;
  }
  return false;
}

/**
 * Every answer from the API itself carries its request id. Render's own answers while the
 * server starts (a 429, or a 502 to 504) don't.
 */
function fromTheApi(response: Response): boolean {
  return response.headers.has("x-request-id");
}

// How long one request may take before the app stops waiting for it. A phone's networking has
// no limit of its own, and a held or lost connection would otherwise never end.
export const REQUEST_LIMIT_MS = 15_000;

/** GET `path` from the API, given up after `limitMs` or when `signal` aborts. */
async function get(
  send: Send,
  path: string,
  limitMs: number,
  signal?: AbortSignal,
): Promise<Response> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  const timer = setTimeout(stop, limitMs);
  signal?.addEventListener("abort", stop);
  try {
    return await send(
      new Request(`${API_URL}${path}`, { signal: controller.signal }),
    );
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
  }
}

/** The app's settings from the API, or null when the API didn't answer. */
export async function fetchConfig(
  send: Send,
  signal?: AbortSignal,
): Promise<AppConfig | null> {
  try {
    const response = await get(
      send,
      "/api/v1/app/config",
      REQUEST_LIMIT_MS,
      signal,
    );
    if (!response.ok || !fromTheApi(response)) return null;
    return (await response.json()) as AppConfig;
  } catch {
    return null;
  }
}

export type WaitOptions = {
  limitMs?: number;
  firstDelayMs?: number;
  maxDelayMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  /** Stops the wait, such as when the screen goes away. */
  signal?: AbortSignal;
};

export const pause = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Check health until the API answers, backing off from 3 to 10 seconds, for up to 90 seconds,
 * each check given up after 15 seconds. True when it's awake.
 */
export async function waitForApi(
  send: Send,
  {
    limitMs = WAKE_LIMIT_MS,
    firstDelayMs = 3_000,
    maxDelayMs = 10_000,
    now = Date.now,
    sleep = pause,
    signal,
  }: WaitOptions = {},
): Promise<boolean> {
  const deadline = now() + limitMs;
  let delay = firstDelayMs;
  for (;;) {
    if (signal?.aborted) return false;
    // No single check may run past the deadline.
    const left = Math.max(deadline - now(), 1);
    try {
      const response = await get(
        send,
        "/api/v1/health",
        Math.min(REQUEST_LIMIT_MS, left),
        signal,
      );
      if (response.ok && fromTheApi(response)) return true;
    } catch {
      // Not reachable yet, or the check took too long.
    }
    if (signal?.aborted || now() + delay > deadline) return false;
    await sleep(delay);
    delay = Math.min(delay * 1.5, maxDelayMs);
  }
}
