import { QueryClient } from "@tanstack/react-query";

import { onSignedOut } from "../auth/session";
import { onReachedAgain } from "../offline/connection";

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

/** The open screens ask again for what failed, or is still only the saved copy. */
export function askAgain(): void {
  void queryClient.refetchQueries({
    type: "active",
    predicate: ({ state }) =>
      state.status === "error" ||
      state.isInvalidated ||
      // The rest of an earlier week, standing in for today's.
      state.dataUpdatedAt === 0,
  });
}

onReachedAgain(askAgain);
