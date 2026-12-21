/** What Home shows, as the website's apps/web/lib/plan.ts, outfits.ts and insights.ts. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "../api/client";
import { ApiRequestError, readApiError } from "../api/errors";

/** The answer's data, or the API's problem as an error for TanStack Query. */
async function ok<T>(
  request: Promise<{ data?: T; error?: unknown }>,
): Promise<T> {
  const { data, error } = await request;
  if (data !== undefined) return data;
  throw new ApiRequestError(readApiError(error));
}

export const weekKey = (start: string) => ["plan", start] as const;

/** The seven days from `start`, with whatever is planned for each. */
export function useWeek(start: string) {
  return useQuery({
    queryKey: weekKey(start),
    queryFn: () =>
      ok(api.GET("/api/v1/plan", { params: { query: { start } } })),
  });
}

/** Plan every day that isn't locked or worn. */
export function usePlanWeek(start: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      ok(api.POST("/api/v1/plan/generate", { body: { start } })),
    onSuccess: (week) => queryClient.setQueryData(weekKey(start), week),
  });
}

/** What was worn on one day. Home asks only for today, which fits in the first page. */
export function useWearLogsOn(day: string) {
  return useQuery({
    queryKey: ["wear-logs", { on: day }],
    queryFn: () =>
      ok(api.GET("/api/v1/wear-logs", { params: { query: { on: day } } })),
  });
}

/** Mark the outfit planned for `day` as worn: wear counts, the log, and laundry follow. */
export function useWearDay(start: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (day: string) =>
      ok(
        api.POST("/api/v1/plan/days/{day}/wear", { params: { path: { day } } }),
      ),
    onSuccess: async () => {
      await Promise.all(
        [
          weekKey(start),
          ["wear-logs"],
          ["insights"],
          ["items"],
          ["item"],
          ["outfits"],
          ["outfit"],
          ["laundry"],
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      );
    },
  });
}

export function useInsights() {
  return useQuery({
    queryKey: ["insights"],
    queryFn: () => ok(api.GET("/api/v1/insights")),
  });
}
