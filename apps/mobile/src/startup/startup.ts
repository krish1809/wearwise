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

/** The app's settings from the API, or null when the API didn't answer. */
export async function fetchConfig(send: Send): Promise<AppConfig | null> {
  try {
    const response = await send(new Request(`${API_URL}/api/v1/app/config`));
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
};

/**
 * Check health until the API answers, backing off from 3 to 10 seconds, for up to 90 seconds.
 * True when it's awake.
 */
export async function waitForApi(
  send: Send,
  {
    limitMs = WAKE_LIMIT_MS,
    firstDelayMs = 3_000,
    maxDelayMs = 10_000,
    now = Date.now,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  }: WaitOptions = {},
): Promise<boolean> {
  const deadline = now() + limitMs;
  let delay = firstDelayMs;
  for (;;) {
    try {
      const response = await send(new Request(`${API_URL}/api/v1/health`));
      if (response.ok && fromTheApi(response)) return true;
    } catch {
      // Not reachable yet.
    }
    if (now() + delay > deadline) return false;
    await sleep(delay);
    delay = Math.min(delay * 1.5, maxDelayMs);
  }
}
