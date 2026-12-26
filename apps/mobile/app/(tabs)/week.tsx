import { useRouter } from "expo-router";
import CalendarPlus from "lucide-react-native/icons/calendar-plus";
import Trash2 from "lucide-react-native/icons/trash-2";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NETWORK_ERROR, problemFrom } from "../../src/api/errors";
import {
  Alert,
  AppText,
  Button,
  ErrorState,
  Skeleton,
  toast,
} from "../../src/components";
import { usePlanBusy, usePlanWeek, useWeek } from "../../src/home/today";
import { dayLabel } from "../../src/lib/dates";
import { useToday } from "../../src/lib/useToday";
import { isSavedCopy } from "../../src/offline/saved";
import {
  type Profile,
  type Reference,
  useProfile,
  useReference,
} from "../../src/profile/profile";
import { Screen, Waiting } from "../../src/startup/StartGate";
import { useTheme } from "../../src/theme";
import { DayCard } from "../../src/week/DayCard";
import { EventSheet } from "../../src/week/EventSheet";
import { UsualWeekSheet } from "../../src/week/UsualWeekSheet";
import { useDeleteEvent, useEvents, weekdayOf } from "../../src/week/week";

/** My Week, as on the website: seven days planned from the weather, events, and what's clean. */
export default function MyWeek() {
  const { space } = useTheme();
  const insets = useSafeAreaInsets();
  const reference = useReference();
  const profile = useProfile();
  const start = useToday();
  // Kept here, not with the days: loading a new day's week mustn't close an open form.
  const [sheet, setSheet] = useState<"usual" | "event" | null>(null);

  if (
    (reference.isError && !reference.data) ||
    (profile.isError && !profile.data)
  ) {
    return (
      <Screen>
        <ErrorState
          title="Couldn't load this page"
          message="Check your connection and try again."
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => {
                void reference.refetch();
                void profile.refetch();
              }}
            />
          }
        />
      </Screen>
    );
  }
  if (!reference.data || !profile.data) return <Waiting />;
  return (
    // The scroll area starts below the status bar, so nothing passes behind the clock.
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <ScrollView
        contentContainerStyle={{
          padding: space[4],
          paddingBottom: space[5],
          gap: space[4],
          width: "100%",
          maxWidth: 720,
          alignSelf: "center",
        }}
      >
        <AppText variant="heading" accessibilityRole="header">
          My Week
        </AppText>
        <Planner
          start={start}
          reference={reference.data}
          profile={profile.data}
          onOpen={(next) =>
            next === "usual" && isSavedCopy(profile)
              ? toast.error(NETWORK_ERROR)
              : setSheet(next)
          }
        />
      </ScrollView>
      {sheet === "usual" && (
        <UsualWeekSheet
          profile={profile.data}
          reference={reference.data}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "event" && (
        <EventSheet reference={reference.data} onClose={() => setSheet(null)} />
      )}
    </View>
  );
}

function Planner({
  start,
  reference,
  profile,
  onOpen,
}: {
  start: string;
  reference: Reference;
  profile: Profile;
  onOpen: (sheet: "usual" | "event") => void;
}) {
  const { colors, space } = useTheme();
  const router = useRouter();
  const week = useWeek(start);
  const planWeek = usePlanWeek(start);
  const busy = usePlanBusy();
  const names = new Map(reference.occasions.map((o) => [o.id, o.name]));

  if (week.isError && !week.data) {
    return (
      <ErrorState
        title="Couldn't load your week"
        message="Check your connection and try again."
        action={
          <Button
            label="Try again"
            variant="secondary"
            onPress={() => void week.refetch()}
          />
        }
      />
    );
  }
  if (!week.data) {
    return (
      <View
        accessible
        accessibilityLabel="Loading your week"
        style={{ gap: space[3] }}
      >
        <Skeleton height={320} rounded="card" />
        <Skeleton height={320} rounded="card" />
      </View>
    );
  }

  const { days } = week.data;
  const planned = days.some(
    (day) => day.pieces.length > 0 || day.missing.length > 0,
  );
  const noOccasions = days.every((day) => day.occasion_source === "none");
  const usualOccasion = (iso: string) =>
    names.get(
      profile.weekday_occasions[String(weekdayOf(iso))] ||
        profile.occasion_ids[0],
    ) ?? null;

  return (
    <>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
        <Button
          label={planned ? "Plan again" : "Plan my week"}
          loading={planWeek.isPending}
          disabled={busy}
          onPress={() =>
            planWeek.mutate(undefined, {
              onSuccess: () => toast.success("Week planned"),
              onError: (error) => toast.error(problemFrom(error).message),
            })
          }
        />
        <Button
          label="Your usual week"
          variant="secondary"
          onPress={() => onOpen("usual")}
        />
        <Button
          label="Add an event"
          variant="secondary"
          icon={<CalendarPlus size={20} color={colors.ink} />}
          onPress={() => onOpen("event")}
        />
        <Button
          label="Laundry"
          variant="secondary"
          onPress={() => router.push("/laundry")}
        />
        <Button
          label="Trips"
          variant="secondary"
          onPress={() => router.push("/trips")}
        />
      </View>
      {planned && (
        <AppText variant="small" color="ink-soft">
          Planning again keeps locked days and days you&apos;ve worn.
        </AppText>
      )}
      {noOccasions && (
        <Alert>
          Set your usual week first, so each day has an occasion to dress for.
        </Alert>
      )}
      {days.map((day) => (
        <DayCard
          key={day.day}
          day={day}
          start={start}
          reference={reference}
          usualName={usualOccasion(day.day)}
        />
      ))}
      <Events names={names} />
    </>
  );
}

function Events({ names }: { names: Map<string, string> }) {
  const { colors, radius, space } = useTheme();
  const events = useEvents();
  const remove = useDeleteEvent();
  if (events.isError && !events.data) {
    return (
      <View style={{ alignItems: "flex-start", gap: space[2] }}>
        <Alert tone="error">Couldn&apos;t load your events.</Alert>
        <Button
          label="Try again"
          variant="secondary"
          onPress={() => void events.refetch()}
        />
      </View>
    );
  }
  if (!events.data || events.data.length === 0) return null;
  return (
    <View style={{ gap: space[2] }}>
      <AppText variant="title" accessibilityRole="header">
        Coming up
      </AppText>
      {events.data.map((event) => (
        <View
          key={event.id}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: space[2],
            paddingLeft: space[3],
            paddingVertical: space[1],
            borderRadius: radius.control,
            backgroundColor: colors.surface,
          }}
        >
          <View style={{ flex: 1 }}>
            <AppText variant="label">{event.title}</AppText>
            <AppText variant="small" color="ink-soft">
              {`${dayLabel(event.day)} · ${names.get(event.occasion_id) ?? event.occasion_id}`}
            </AppText>
          </View>
          <Button
            label="Delete"
            accessibilityLabel={`Delete ${event.title}`}
            variant="quiet"
            icon={<Trash2 size={20} color={colors.ink} />}
            loading={remove.isPending && remove.variables === event.id}
            disabled={remove.isPending}
            onPress={() =>
              remove.mutate(event.id, {
                onSuccess: () => toast.success("Event deleted"),
                onError: (error) => toast.error(problemFrom(error).message),
              })
            }
          />
        </View>
      ))}
    </View>
  );
}
