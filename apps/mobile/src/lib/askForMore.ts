import type { QueryClient, QueryKey } from "@tanstack/react-query";

type Pages = {
  hasNextPage: boolean;
  fetchNextPage: (options: { cancelRefetch: boolean }) => Promise<unknown>;
};

/**
 * The next page, for a list scrolled to its end. After a page fails the list asks again on every
 * render, so nothing is sent then: the person asks, with "Try again". The list can also ask
 * before it's drawn again, so this looks at the query as it is now, not as it was drawn.
 */
export function askForMore(
  queryClient: QueryClient,
  queryKey: QueryKey,
  list: Pages,
): void {
  const now = queryClient.getQueryState(queryKey);
  const failed =
    now?.status === "error" &&
    now.fetchMeta?.fetchMore?.direction === "forward";
  // A second ask while the page is on its way joins the first.
  if (list.hasNextPage && !failed)
    void list.fetchNextPage({ cancelRefetch: false });
}
