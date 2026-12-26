/** What Home shows, as the website's apps/web/lib/plan.ts, outfits.ts and insights.ts. */
import {
  type QueryClient,
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { components } from "@wearwise/api-client";

import { api } from "../api/client";
import { ApiRequestError, readApiError } from "../api/errors";
import { isReachable } from "../offline/connection";

/** The answer's data, or the API's problem as an error for TanStack Query. */
async function ok<T>(
  request: Promise<{ data?: T; error?: unknown }>,
): Promise<T> {
  const { data, error } = await request;
  if (data !== undefined) return data;
  throw new ApiRequestError(readApiError(error));
}

type Week = components["schemas"]["WeekOut"];

export const weekKey = (start: string) => ["plan", start] as const;

/** Shared by everything that writes to the plan: planning, a day's changes, and wearing it. */
export const planChange = ["plan-change"] as const;

/**
 * Whether the plan is being written to. Planning works from the days as they were when it
 * started, so nothing else may change them until it answers.
 */
export function usePlanBusy(): boolean {
  return useIsMutating({ mutationKey: planChange }) > 0;
}

/** Shows a change the API answered with. A refetch that began before it can't undo it. */
export function showWeek(
  queryClient: QueryClient,
  start: string,
  update: (week: Week | undefined) => Week | undefined,
) {
  const queryKey = weekKey(start);
  const refetching = queryClient.isFetching({ queryKey }) > 0;
  queryClient.setQueryData<Week>(queryKey, update);
  if (refetching) void queryClient.invalidateQueries({ queryKey });
}

/** What a week saved on an earlier day says about the days from `start` on. */
function restOfSavedWeek(
  queryClient: QueryClient,
  start: string,
): Week | undefined {
  const weeks = queryClient.getQueriesData<Week>({ queryKey: ["plan"] });
  let latest: Week | undefined;
  for (const [, week] of weeks) {
    if (!week || (latest && week.start <= latest.start)) continue;
    if (week.days.some((day) => day.day === start)) latest = week;
  }
  return (
    latest && {
      ...latest,
      start,
      days: latest.days.filter((day) => day.day >= start),
    }
  );
}

/** The seven days from `start`, with whatever is planned for each. */
export function useWeek(start: string) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: weekKey(start),
    // Without a connection, yesterday's saved week still knows today's outfit. Asked anew at once.
    initialData: () =>
      isReachable() ? undefined : restOfSavedWeek(queryClient, start),
    initialDataUpdatedAt: 0,
    queryFn: () =>
      ok(api.GET("/api/v1/plan", { params: { query: { start } } })),
  });
}

/** Plan every day that isn't locked or worn. */
export function usePlanWeek(start: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: planChange,
    mutationFn: () =>
      ok(api.POST("/api/v1/plan/generate", { body: { start } })),
    onSuccess: (week) => showWeek(queryClient, start, () => week),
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
    mutationKey: planChange,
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
