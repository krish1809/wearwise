/** The wardrobe's data, as the website's apps/web/lib/wardrobe.ts and wardrobe-filters.ts. */
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { components } from "@wearwise/api-client";

import { api } from "../api/client";
import { ApiRequestError, readApiError } from "../api/errors";

export type Item = components["schemas"]["ItemDetailOut"];
export type ItemSummary = components["schemas"]["ItemOut"];
export type NewItem = components["schemas"]["ItemCreate"];
export type ItemChanges = components["schemas"]["ItemUpdate"];
export type Category = components["schemas"]["CategoryOut"];

export const SORTS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "category", label: "By category" },
] as const;
export type Sort = (typeof SORTS)[number]["value"];

/** What the wardrobe grid shows. Lists match any of their values; the filters combine. */
export type WardrobeFilters = {
  q: string;
  group: string[];
  color: string[];
  season: string[];
  occasion: string[];
  style: string[];
  status: string[];
  archived: boolean;
  sort: Sort;
};

export const LIST_FILTERS = [
  "group",
  "color",
  "season",
  "occasion",
  "style",
  "status",
] as const;
export type ListFilter = (typeof LIST_FILTERS)[number];

export const NO_FILTERS: WardrobeFilters = {
  q: "",
  group: [],
  color: [],
  season: [],
  occasion: [],
  style: [],
  status: [],
  archived: false,
  sort: "newest",
};

export const PAGE_SIZE = 24;

export const itemsQueryKey = ["items"] as const;
export const categoriesQueryKey = ["categories"] as const;
export const itemQueryKey = (id: string) => ["item", id] as const;

async function ok<T>(
  request: Promise<{ data?: T; error?: unknown }>,
): Promise<T> {
  const { data, error } = await request;
  if (data !== undefined) return data;
  throw new ApiRequestError(readApiError(error));
}

/** `slot` narrows the list to one part of an outfit, for the outfit studio and remix. */
export function useItems(filters: WardrobeFilters & { slot?: string[] }) {
  return useInfiniteQuery({
    queryKey: [...itemsQueryKey, filters],
    queryFn: ({ pageParam }) =>
      ok(
        api.GET("/api/v1/items", {
          params: {
            query: {
              ...filters,
              q: filters.q.trim() || undefined,
              limit: PAGE_SIZE,
              cursor: pageParam,
            },
          },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.next_cursor ?? undefined,
  });
}

export function useItem(id: string) {
  return useQuery({
    queryKey: itemQueryKey(id),
    queryFn: () =>
      ok(
        api.GET("/api/v1/items/{item_id}", {
          params: { path: { item_id: id } },
        }),
      ),
  });
}

export function useCategories() {
  return useQuery({
    queryKey: categoriesQueryKey,
    queryFn: () => ok(api.GET("/api/v1/categories")),
    staleTime: 5 * 60_000,
  });
}

/**
 * The lists that show items stay open behind an item's page, and so do the pages of the pieces
 * in its matching set, which show it too: refresh them all.
 */
function useRefreshLists() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [
        itemsQueryKey,
        ["item"],
        ["outfits"],
        ["outfit"],
        ["laundry"],
        ["plan"],
        // What a purchase would add goes by what's owned.
        ["candidates"],
        ["candidate"],
        ["shopping"],
        ["insights"],
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
}

/** After any change: the item's own page gets the new version, and every list refetches. */
function useItemSaved() {
  const queryClient = useQueryClient();
  const refresh = useRefreshLists();
  return async (item: Item) => {
    queryClient.setQueryData(itemQueryKey(item.id), item);
    await refresh();
  };
}

export function useCreateItem() {
  const saved = useItemSaved();
  return useMutation({
    mutationFn: (body: NewItem) => ok(api.POST("/api/v1/items", { body })),
    onSuccess: saved,
  });
}

/** For adding several: `create` each, then `refresh` the lists once. */
export function useCreateItems() {
  const refresh = useRefreshLists();
  return {
    create: (body: NewItem) => ok(api.POST("/api/v1/items", { body })),
    refresh,
  };
}

export function useUpdateItem(id: string) {
  const saved = useItemSaved();
  return useMutation({
    mutationFn: (body: ItemChanges) =>
      ok(
        api.PATCH("/api/v1/items/{item_id}", {
          params: { path: { item_id: id } },
          body,
        }),
      ),
    onSuccess: saved,
  });
}

export function useArchiveItem(id: string) {
  const saved = useItemSaved();
  return useMutation({
    mutationFn: (archive: boolean) =>
      ok(
        api.POST(
          archive
            ? "/api/v1/items/{item_id}/archive"
            : "/api/v1/items/{item_id}/restore",
          { params: { path: { item_id: id } } },
        ),
      ),
    onSuccess: saved,
  });
}

export function useDeleteItem(id: string) {
  const queryClient = useQueryClient();
  const refresh = useRefreshLists();
  return useMutation({
    mutationFn: async () => {
      const { error, response } = await api.DELETE("/api/v1/items/{item_id}", {
        params: { path: { item_id: id } },
      });
      if (!response.ok) throw new ApiRequestError(readApiError(error));
    },
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: itemQueryKey(id) });
      await refresh();
    },
  });
}

/** Pair the item with another one, or take it out of its matching set. */
export function useSetLink(id: string) {
  const saved = useItemSaved();
  const params = { path: { item_id: id } };
  return useMutation({
    mutationFn: (otherId: string | null) =>
      ok(
        otherId
          ? api.POST("/api/v1/items/{item_id}/set", {
              params,
              body: { item_id: otherId },
            })
          : api.DELETE("/api/v1/items/{item_id}/set", { params }),
      ),
    onSuccess: saved,
  });
}

/** "Navy · T-shirt": the line under an item's name. */
export function itemDetail(
  item: Pick<ItemSummary, "color_primary" | "category_id">,
  colourNames: Map<string, string>,
  categoryNames: Map<string, string>,
): string {
  return [
    colourNames.get(item.color_primary),
    categoryNames.get(item.category_id),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function activeCount(filters: WardrobeFilters): number {
  return LIST_FILTERS.reduce((sum, name) => sum + filters[name].length, 0);
}

export function withToggled(
  filters: WardrobeFilters,
  name: ListFilter,
  value: string,
): WardrobeFilters {
  const values = filters[name];
  return {
    ...filters,
    [name]: values.includes(value)
      ? values.filter((existing) => existing !== value)
      : [...values, value],
  };
}

export function cleared(filters: WardrobeFilters): WardrobeFilters {
  return {
    ...filters,
    ...Object.fromEntries(LIST_FILTERS.map((name) => [name, []])),
  };
}
