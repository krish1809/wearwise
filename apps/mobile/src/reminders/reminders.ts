/** What the phone reminds you of, worked out from what the app already knows. */
import type { components } from "@wearwise/api-client";

import { todayIso } from "../lib/dates";
import { piecesName } from "../lib/text";

type Week = components["schemas"]["WeekOut"];
type Logs = components["schemas"]["WearLogPage"];
type Candidate = components["schemas"]["CandidateOut"];

export const KINDS = ["outfit", "wait", "plan"] as const;
export type Kind = (typeof KINDS)[number];

/** Whether it's on, and when it comes: "08:00" on this phone's clock. */
export type Setting = { on: boolean; time: string };
export type Settings = Record<Kind, Setting>;

export type Reminder = {
  /** Its kind, then what it's about: "outfit:2026-12-28". */
  id: string;
  title: string;
  body: string;
  /** Once, or every week on a day (1 is Sunday, as the phone counts). */
  when: { at: number } | { weekday: number; hour: number; minute: number };
};

// Where a phone allows few waiting notifications (iPhone: 64), the nearest days matter most.
const MOST_WAITS = 40;

const clock = (time: string) => time.split(":").map(Number);

function at(day: string, time: string): number {
  return new Date(`${day}T${time}:00`).getTime();
}

/** Each planned day's outfit, on its morning. Days without a plan, or already worn, stay quiet. */
export function outfitReminders(
  week: Week,
  logs: Logs | undefined,
  time: string,
  now: Date,
): Reminder[] {
  const today = todayIso(now);
  return week.days
    .filter(
      ({ day, pieces, worn }) =>
        pieces.length > 0 &&
        !worn &&
        !(day === today && (logs?.logs.length ?? 0) > 0),
    )
    .map(({ day, pieces }) => ({
      id: `outfit:${day}`,
      title: "Today's outfit",
      body: piecesName(pieces),
      when: { at: at(day, time) },
    }))
    .filter(({ when }) => when.at > now.getTime());
}

/** "Sleep on it": what's on the shopping list, on the day chosen to be asked again. */
export function waitReminders(
  candidates: Candidate[],
  waiting: readonly string[],
  time: string,
  now: Date,
): Reminder[] {
  return candidates
    .flatMap(({ id, display_name, remind_on, status }) =>
      remind_on && waiting.includes(status)
        ? [
            {
              id: `wait:${id}`,
              title: "Still want it?",
              body: `${display_name}: you wanted to think it over until today.`,
              when: { at: at(remind_on, time) },
            },
          ]
        : [],
    )
    .filter(({ when }) => when.at > now.getTime())
    .sort((a, b) => a.when.at - b.when.at)
    .slice(0, MOST_WAITS);
}

/** Every Sunday. */
export function planReminders(time: string): Reminder[] {
  const [hour, minute] = clock(time);
  return [
    {
      id: "plan:sunday",
      title: "Plan your week",
      body: "Choose outfits for the days ahead in My Week.",
      when: { weekday: 1, hour, minute },
    },
  ];
}

/** The page a reminder opens. */
export function pageFor(id: string) {
  const [kind, about] = id.split(":");
  if (kind === "outfit") return "/" as const;
  if (kind === "plan") return "/week" as const;
  if (kind === "wait" && about)
    return { pathname: "/shopping/[id]", params: { id: about } } as const;
  return null;
}
