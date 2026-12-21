/** Saved outfits, as the website's apps/web/lib/outfits.ts. */
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { components } from "@wearwise/api-client";

import { api } from "../api/client";
import { ApiRequestError, readApiError } from "../api/errors";
import { dayPhrase } from "../lib/dates";

export type Outfit = components["schemas"]["OutfitOut"];
type OutfitChanges = components["schemas"]["OutfitUpdate"];
type NewWearLog = components["schemas"]["WearLogCreate"];

const outfitsKey = ["outfits"] as const;
const outfitKey = (id: string) => ["outfit", id] as const;
const deletedKey = ["deleted-outfits"] as const;

async function ok<T>(
  request: Promise<{ data?: T; error?: unknown }>,
): Promise<T> {
  const { data, error } = await request;
  if (data !== undefined) return data;
  throw new ApiRequestError(readApiError(error));
}

export function useOutfits(favorite: boolean) {
  return useInfiniteQuery({
    queryKey: [...outfitsKey, { favorite }],
    queryFn: ({ pageParam }) =>
      ok(
        api.GET("/api/v1/outfits", {
          params: {
            query: { favorite: favorite || undefined, cursor: pageParam },
          },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.next_cursor ?? undefined,
  });
}

export function useOutfit(id: string) {
  return useQuery({
    queryKey: outfitKey(id),
    queryFn: () =>
      ok(
        api.GET("/api/v1/outfits/{outfit_id}", {
          params: { path: { outfit_id: id } },
        }),
      ),
  });
}

/** Outfits, their pages, and every wear count can change together: refresh them all. */
function useRefreshWardrobe() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [
        outfitsKey,
        ["outfit"],
        ["wear-logs"],
        ["items"],
        ["item"],
        ["insights"],
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );
}

export function useUpdateOutfit(id: string) {
  const queryClient = useQueryClient();
  const refresh = useRefreshWardrobe();
  return useMutation({
    mutationFn: (body: OutfitChanges) =>
      ok(
        api.PATCH("/api/v1/outfits/{outfit_id}", {
          params: { path: { outfit_id: id } },
          body,
        }),
      ),
    // Favouriting answers at once on screen, and rolls back if the save fails.
    onMutate: async (body) => {
      await queryClient.cancelQueries({ queryKey: outfitKey(id) });
      const before = queryClient.getQueryData<Outfit>(outfitKey(id));
      if (
        before &&
        body.is_favorite !== undefined &&
        body.is_favorite !== null
      ) {
        queryClient.setQueryData<Outfit>(outfitKey(id), {
          ...before,
          is_favorite: body.is_favorite,
        });
      }
      return { before };
    },
    onError: (_error, _body, context) => {
      if (context?.before)
        queryClient.setQueryData(outfitKey(id), context.before);
    },
    onSuccess: async (outfit) => {
      queryClient.setQueryData(outfitKey(id), outfit);
      await refresh();
    },
  });
}

export function useDuplicateOutfit(id: string) {
  const refresh = useRefreshWardrobe();
  return useMutation({
    mutationFn: () =>
      ok(
        api.POST("/api/v1/outfits/{outfit_id}/duplicate", {
          params: { path: { outfit_id: id } },
        }),
      ),
    onSuccess: refresh,
  });
}

export function useDeleteOutfit(id: string) {
  const queryClient = useQueryClient();
  const refresh = useRefreshWardrobe();
  return useMutation({
    mutationFn: async () => {
      const { error, response } = await api.DELETE(
        "/api/v1/outfits/{outfit_id}",
        { params: { path: { outfit_id: id } } },
      );
      if (!response.ok) throw new ApiRequestError(readApiError(error));
    },
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: outfitKey(id) });
      queryClient.setQueryData<string[]>(deletedKey, (ids = []) => [
        ...ids,
        id,
      ]);
      await refresh();
    },
  });
}

/** Outfits deleted while a suggestion they were saved from is still on screen. */
export function useDeletedOutfits(): string[] {
  // Only what useDeleteOutfit puts there; there's nothing to fetch.
  return (
    useQuery<string[]>({
      queryKey: deletedKey,
      queryFn: () => [],
      enabled: false,
    }).data ?? []
  );
}

/** Mark something as worn. Logging the same outfit twice for one day keeps one log. */
export function useLogWear() {
  const refresh = useRefreshWardrobe();
  return useMutation({
    mutationFn: (body: NewWearLog) =>
      ok(api.POST("/api/v1/wear-logs", { body })),
    onSuccess: refresh,
  });
}

/** "Worn 3 times, last on Mon, 12 Oct", or "Not worn yet". */
export function wornLine(outfit: Outfit): string {
  if (!outfit.last_worn_on) return "Not worn yet";
  const times = outfit.wear_count === 1 ? "time" : "times";
  return `Worn ${outfit.wear_count} ${times}, last ${dayPhrase(outfit.last_worn_on)}`;
}
