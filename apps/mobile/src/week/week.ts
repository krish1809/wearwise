/** My Week's requests, as the website's apps/web/lib/plan.ts. Home's are in ../home/today. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { components } from "@wearwise/api-client";

import { api } from "../api/client";
import { ApiRequestError, readApiError } from "../api/errors";
import { planChange, showWeek } from "../home/today";

export type Week = components["schemas"]["WeekOut"];
export type PlanDay = components["schemas"]["PlanDayOut"];
export type DayChange = components["schemas"]["DayChange"];
export type NewEvent = components["schemas"]["EventIn"];
export type Laundry = components["schemas"]["LaundryOut"];

async function ok<T>(
  request: Promise<{ data?: T; error?: unknown }>,
): Promise<T> {
  const { data, error } = await request;
  if (data !== undefined) return data;
  throw new ApiRequestError(readApiError(error));
}

/** Lock a day, choose its occasion, or swap its outfit. The API answers with the day. */
export function useChangeDay(start: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: planChange,
    mutationFn: ({ day, changes }: { day: string; changes: DayChange }) =>
      ok(
        api.PATCH("/api/v1/plan/days/{day}", {
          params: { path: { day }, query: { start } },
          body: changes,
        }),
      ),
    onSuccess: (day) =>
      showWeek(
        queryClient,
        start,
        (week) =>
          week && {
            ...week,
            days: week.days.map((d) => (d.day === day.day ? day : d)),
          },
      ),
  });
}

/** Other outfits for a day that keep the rest of the week within the rules; asked anew. */
export function useDayOptions(start: string, day: string) {
  return useQuery({
    queryKey: ["plan-options", start, day],
    queryFn: () =>
      ok(
        api.GET("/api/v1/plan/days/{day}/options", {
          params: { path: { day }, query: { start } },
        }),
      ),
    gcTime: 0,
  });
}

export function useEvents() {
  return useQuery({
    queryKey: ["events"],
    queryFn: () => ok(api.GET("/api/v1/events")),
  });
}

/** Events change a day's occasion: refresh the plan too. */
function useRefreshEvents() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      [["events"], ["plan"]].map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }),
      ),
    );
}

export function useCreateEvent() {
  const refresh = useRefreshEvents();
  return useMutation({
    mutationFn: (body: NewEvent) => ok(api.POST("/api/v1/events", { body })),
    onSuccess: refresh,
  });
}

export function useDeleteEvent() {
  const refresh = useRefreshEvents();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error, response } = await api.DELETE(
        "/api/v1/events/{event_id}",
        { params: { path: { event_id: id } } },
      );
      if (!response.ok) throw new ApiRequestError(readApiError(error));
    },
    onSuccess: refresh,
  });
}

export const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

/** The weekday index the API uses: 0 is Monday. */
export function weekdayOf(iso: string): number {
  return (new Date(`${iso}T00:00:00`).getDay() + 6) % 7;
}

/** What's in the wash, or worn as often as it goes between washes. */
export function useLaundry() {
  return useQuery({
    queryKey: ["laundry"],
    queryFn: () => ok(api.GET("/api/v1/laundry")),
  });
}

/** Clean again: the plan can use them, and their pages say so. */
export function useLaundryDone() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemIds: string[]) =>
      ok(api.POST("/api/v1/laundry/done", { body: { item_ids: itemIds } })),
    onSuccess: async (laundry) => {
      queryClient.setQueryData(["laundry"], laundry);
      await Promise.all(
        [["items"], ["item"], ["plan"]].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}
