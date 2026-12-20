import { QueryClient } from "@tanstack/react-query";

import { onSignedOut } from "../auth/session";

/**
 * The app's cache of what the API said, shared by every screen. Requests already retry a
 * renewed sign-in in the client, so a failed query isn't tried again here.
 */
export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
});

/** One person's wardrobe and profile never show to the next person on this phone. */
export function forgetOnSignOut(): () => void {
  return onSignedOut(() => queryClient.clear());
}

forgetOnSignOut();
