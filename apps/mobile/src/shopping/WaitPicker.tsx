import { View } from "react-native";

import { problemFrom } from "../api/errors";
import { AppText, Button, FilterChip, toast } from "../components";
import { dayLabel, dayPhrase, todayIso } from "../lib/dates";
import { useTheme } from "../theme";
import { type Candidate, useUpdateCandidate } from "./shopping";

const WAITS = [
  { days: 7, label: "1 week" },
  { days: 14, label: "2 weeks" },
  { days: 30, label: "1 month" },
];

// Statuses where it's still wanted, so waiting makes sense.
export const WAITING = ["considering", "buy_next", "later"];

function inDays(days: number): string {
  const day = new Date();
  day.setDate(day.getDate() + days);
  return todayIso(day);
}

/** Sleep on it: choose when to be asked again whether it's still wanted. */
export function WaitPicker({ candidate }: { candidate: Candidate }) {
  const { space } = useTheme();
  const update = useUpdateCandidate(candidate.id);

  async function remind(day: string | null) {
    try {
      await update.mutateAsync({ remind_on: day });
      toast.success(
        day ? `We'll ask again ${dayPhrase(day)}.` : "Stopped waiting.",
      );
    } catch (error) {
      toast.error(problemFrom(error).message);
    }
  }

  if (candidate.reminder_due) return <StillWant candidate={candidate} />;
  if (candidate.remind_on) {
    return (
      <View style={{ gap: space[1], alignItems: "flex-start" }}>
        <AppText variant="small" color="ink-soft">
          Sleeping on it: we&apos;ll ask if you still want it{" "}
          {dayPhrase(candidate.remind_on)}.
        </AppText>
        <Button
          label="Stop waiting"
          variant="secondary"
          loading={update.isPending}
          onPress={() => void remind(null)}
        />
      </View>
    );
  }
  return (
    <View style={{ gap: space[1] }}>
      <AppText variant="small" color="ink-soft">
        Not sure? Ask me again in
      </AppText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[1] }}>
        {WAITS.map((wait) => (
          <FilterChip
            key={wait.days}
            label={wait.label}
            selected={false}
            disabled={update.isPending}
            onPress={() => void remind(inDays(wait.days))}
          />
        ))}
      </View>
    </View>
  );
}

/** The day has come: keep it on the list, or skip it (with an undo). */
export function StillWant({ candidate }: { candidate: Candidate }) {
  const { space } = useTheme();
  const update = useUpdateCandidate(candidate.id);

  async function save(
    changes: { remind_on: null } | { status: string },
    done?: () => void,
  ) {
    try {
      await update.mutateAsync(changes);
      done?.();
    } catch (error) {
      toast.error(problemFrom(error).message);
    }
  }

  const skip = () =>
    save({ status: "skipped" }, () =>
      toast.success("Skipped", {
        action: {
          label: "Undo",
          // The reminder day has passed, so it isn't set again.
          onClick: () => void save({ status: candidate.status }),
        },
      }),
    );

  return (
    <View style={{ gap: space[1] }}>
      <AppText variant="small">
        You wanted to think it over until{" "}
        {candidate.remind_on ? dayLabel(candidate.remind_on) : "today"}. Still
        want it?
      </AppText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[1] }}>
        <Button
          label="Yes, keep it"
          accessibilityLabel={`Yes, keep ${candidate.display_name}`}
          variant="secondary"
          disabled={update.isPending}
          onPress={() =>
            void save({ remind_on: null }, () =>
              toast.success("Kept on your list."),
            )
          }
        />
        <Button
          label="Skip it"
          accessibilityLabel={`Skip ${candidate.display_name}`}
          variant="quiet"
          disabled={update.isPending}
          onPress={() => void skip()}
        />
      </View>
    </View>
  );
}
