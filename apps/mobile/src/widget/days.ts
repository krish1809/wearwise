import type { components } from "@wearwise/api-client";
import { dark, light } from "@wearwise/tokens";

import { listed, piecesName } from "../lib/text";

type Week = components["schemas"]["WeekOut"];
type Logs = components["schemas"]["WearLogPage"];

/** One day as the widget shows it. */
export type WidgetDay = { day: string; title: string; line: string };

const shades = (theme: typeof light | typeof dark) => ({
  surface: theme.surface,
  ink: theme.ink,
  soft: theme["ink-soft"],
});
/** The widget draws outside the app, so its colours travel with what it shows. */
export const COLORS = { light: shades(light), dark: shades(dark) };

export const NOTHING_KNOWN = "Open WearWise to see today's outfit.";

/** The week from today on: what's worn, what's planned, or that nothing is. */
export function widgetDays(
  week: Week,
  logs: Logs | undefined,
  today: string,
): WidgetDay[] {
  return week.days
    .filter(({ day }) => day >= today)
    .map(({ day, pieces, worn }) => {
      const date = new Date(`${day}T00:00:00`).toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
      });
      const wore =
        day === today
          ? (logs?.logs ?? []).flatMap((log) =>
              log.pieces.map((piece) => piece.name),
            )
          : [];
      if (wore.length > 0)
        return { day, title: `${date}: worn`, line: listed(wore) };
      if (pieces.length === 0)
        return {
          day,
          title: date,
          line: "Nothing planned. Tap to plan your week.",
        };
      return {
        day,
        title: `${date}: ${worn ? "worn" : "planned"}`,
        line: piecesName(pieces),
      };
    });
}
