/**
 * Staying signed in (M13). The access token in the cookie lasts 15 minutes. When the API answers
 * 401 `token_expired`, the refresh cookie is swapped for new tokens (`POST /auth/refresh`), once
 * for every request waiting on it, and each request is sent once more. When the swap fails, or
 * the API says nobody is signed in, listeners hear about it, and logged-in pages send the person
 * to log in.
 *
 * The cookies are httpOnly, so this code never sees a token: the browser sends them, and the
 * API sets new ones.
 */

type Send = (request: Request) => Promise<Response>;

const REFRESH_PATH = "/api/v1/auth/refresh";
// The 401s that mean this browser isn't signed in. Others, such as a wrong password, don't.
const SIGNED_OUT = new Set(["not_authenticated", "token_invalid"]);
// A request answered 401 just after a refresh was sent before it: it needs no refresh of its own.
const FRESH_FOR_MS = 10_000;

// How a refresh went: the browser is logged in again, it isn't (the API said so), or the API
// couldn't be reached to ask.
type Outcome = "renewed" | "signed-out" | "unreachable";

let send: Send = (request) => globalThis.fetch(request);
let refreshing: Promise<Outcome> | null = null;
let refreshedAt = Number.NEGATIVE_INFINITY;
const listeners = new Set<() => void>();

/** Hear when this browser turns out not to be signed in. Returns a function that stops it. */
export function onSignedOut(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function signedOut(): void {
  for (const listener of listeners) listener();
}

async function errorCode(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.clone().json();
    const code = (body as { error?: { code?: unknown } } | null)?.error?.code;
    return typeof code === "string" ? code : null;
  } catch {
    return null;
  }
}

/** Tell listeners if the API's answer means this browser isn't signed in. */
async function notice(response: Response): Promise<void> {
  if (response.status !== 401) return;
  const code = await errorCode(response);
  if (code && SIGNED_OUT.has(code)) signedOut();
}

/**
 * Swap the refresh cookie for new tokens. Every caller waiting at the same time shares one
 * request, and a refresh in the last few seconds counts. When the API says the browser isn't
 * signed in, listeners hear.
 */
function renew(): Promise<Outcome> {
  if (Date.now() - refreshedAt < FRESH_FOR_MS)
    return Promise.resolve("renewed");
  refreshing ??= send(
    new Request(new URL(REFRESH_PATH, globalThis.location.origin), {
      method: "POST",
      headers: { "X-Requested-With": "fetch" },
    }),
  )
    .then(
      (response): Outcome => {
        if (response.ok) {
          refreshedAt = Date.now();
          return "renewed";
        }
        if (response.status === 401) {
          signedOut();
          return "signed-out";
        }
        return "unreachable";
      },
      (): Outcome => "unreachable",
    )
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** For photos: true when the browser is signed in again. */
export async function refreshSignIn(): Promise<boolean> {
  return (await renew()) === "renewed";
}

/** Forget the last refresh. For tests. */
export function resetSignIn(): void {
  refreshing = null;
  refreshedAt = Number.NEGATIVE_INFINITY;
  listeners.clear();
}

/**
 * The API client's fetch, around `inner` (which waits for a sleeping server): a request whose
 * access token has expired is sent once more after the shared refresh.
 */
export function createSignedInFetch(inner: Send): Send {
  send = inner;
  return async (request) => {
    const isRefresh =
      new URL(request.url, "http://local").pathname === REFRESH_PATH;
    // Copied before sending, because sending uses up the body.
    const retry = isRefresh ? null : request.clone();
    const response = await inner(request);
    if (response.status !== 401 || !retry) return response;
    if ((await errorCode(response)) !== "token_expired") {
      await notice(response);
      return response;
    }
    const outcome = await renew();
    if (outcome === "renewed") {
      const again = await inner(retry);
      await notice(again);
      return again;
    }
    // The refresh has told the listeners.
    if (outcome === "signed-out") return response;
    // A network failure, not a signed-out person: the page says it couldn't reach WearWise.
    throw new TypeError("Couldn't reach WearWise to renew the sign-in.");
  };
}
