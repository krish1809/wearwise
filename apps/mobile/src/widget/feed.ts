/**
 * Keeps the home screen's widget up to date. A widget can't ask the API itself, so whenever Home's
 * answers change, the app hands it the week from today on. Logging out empties it.
 */
import type { components } from "@wearwise/api-client";
import { requireOptionalNativeModule } from "expo";

import { queryClient } from "../api/query";
import { onSignedOut } from "../auth/session";
import { weekKey } from "../home/today";
import { todayIso } from "../lib/dates";
import { type WidgetDay, widgetDays } from "./days";

let shown = "";

function show(days: WidgetDay[]): void {
  const next = JSON.stringify(days);
  if (next === shown) return;
  // Expo Go has no widgets, and loading them there would stop the app.
  if (!requireOptionalNativeModule("ExpoWidgets")) return;
  const { showDays } =
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require("./TodayWidget") as typeof import("./TodayWidget");
  try {
    showDays(days);
    shown = next;
  } catch {
    // The app works the same without its widget; the next answer tries again.
  }
}

export function startWidget(): () => void {
  const stops = [
    onSignedOut(() => show([])),
    queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "success") return;
      const kind = event.query.queryKey[0];
      if (kind !== "plan" && kind !== "wear-logs") return;
      const today = todayIso();
      const week = queryClient.getQueryData<components["schemas"]["WeekOut"]>(
        weekKey(today),
      );
      if (!week) return;
      const logs = queryClient.getQueryData<
        components["schemas"]["WearLogPage"]
      >(["wear-logs", { on: today }]);
      show(widgetDays(week, logs, today));
    }),
  ];
  return () => stops.forEach((stop) => stop());
}

startWidget();
