import { useRouter } from "expo-router";
import CloudSun from "lucide-react-native/icons/cloud-sun";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { problemFrom } from "../../src/api/errors";
import { useUser } from "../../src/auth/AuthProvider";
import { LogOutButton } from "../../src/auth/LogOutButton";
import {
  Alert,
  AppText,
  Button,
  Card,
  OutfitBoard,
  Skeleton,
  toast,
} from "../../src/components";
import {
  useInsights,
  usePlanBusy,
  usePlanWeek,
  useWearDay,
  useWearLogsOn,
  useWeek,
} from "../../src/home/today";
import { formatRupees } from "../../src/lib/money";
import { listed, lowerFirst, piecesName } from "../../src/lib/text";
import { useToday } from "../../src/lib/useToday";
import { weatherLine } from "../../src/lib/weather";
import { boardReference, useBoardPieces } from "../../src/outfits/board";
import {
  type Reference,
  useDismissOnboardingReminder,
  useProfile,
  useReference,
} from "../../src/profile/profile";
import { useTheme } from "../../src/theme";

/** Home, as on the website: today's outfit and weather, one insight, and reminders. */
export default function Home() {
  const { space } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const user = useUser();
  const firstName = user.name?.split(/\s+/)[0];

  return (
    <ScrollView
      contentContainerStyle={{
        padding: space[4],
        paddingTop: insets.top + space[4],
        paddingBottom: insets.bottom + space[5],
        gap: space[4],
        width: "100%",
        maxWidth: 720,
        alignSelf: "center",
      }}
    >
      <View style={{ gap: space[2] }}>
        <AppText variant="heading" accessibilityRole="header">
          {firstName ? `Hello, ${firstName}` : "Hello"}
        </AppText>
        <AppText color="ink-soft">
          {user.demo_ends_at
            ? "A sample wardrobe, yours for a day. Start with an outfit for today: everything works as it would with your own clothes."
            : `You're logged in as ${user.email}.`}
        </AppText>
        {user.demo_ends_at && (
          <View
            style={{
              alignItems: "flex-start",
              gap: space[1],
              marginTop: space[1],
            }}
          >
            <AppText variant="small" color="ink-soft">
              To log in or make your own account, leave the demo first. This one
              then closes for good, but you can start another.
            </AppText>
            <LogOutButton label="Leave the demo" />
          </View>
        )}
      </View>
      <Today />
      <Button
        label="Suggest outfits"
        variant="secondary"
        onPress={() => router.push("/suggest")}
      />
      <OneInsight />
      <FinishSetup />
    </ScrollView>
  );
}

/**
 * Today's weather and what was worn: or the outfit planned for today, with "I wore this"; or,
 * with nothing planned, "Plan my week".
 */
function Today() {
  const { space } = useTheme();
  const router = useRouter();
  const today = useToday();
  const logs = useWearLogsOn(today);
  const week = useWeek(today);
  const reference = useReference();
  const plan = usePlanWeek(today);
  const wear = useWearDay(today);
  const busy = usePlanBusy();

  const day = week.data?.days[0];
  const planned = day && day.pieces.length > 0 && !day.worn ? day : null;
  // Without a connection it can't say nothing was worn today, but it can still show the plan.
  const failedLogs = logs.isError && !logs.data;
  const noLogs = failedLogs && problemFrom(logs.error).code === "network";

  if ((week.isError && !week.data) || (failedLogs && !(noLogs && planned))) {
    return (
      <Card>
        <AppText variant="title" accessibilityRole="header">
          Today
        </AppText>
        <Alert tone="error">
          {problemFrom(logs.error ?? week.error).message}
        </Alert>
        <View style={{ alignSelf: "flex-start" }}>
          <Button
            label="Try again"
            variant="secondary"
            onPress={() => {
              void logs.refetch();
              void week.refetch();
            }}
          />
        </View>
      </Card>
    );
  }
  if ((!logs.data && !noLogs) || !week.data) {
    return (
      <View accessibilityLabel="Loading today" style={{ gap: space[2] }}>
        <Skeleton height={28} width="40%" />
        <Skeleton height={180} rounded="card" />
      </View>
    );
  }

  const worn = logs.data?.logs ?? [];
  const pieces = worn.flatMap((log) => log.pieces.map((piece) => piece.name));

  return (
    <Card highlight={planned !== null && worn.length === 0}>
      <AppText variant="title" accessibilityRole="header">
        Today
      </AppText>
      {day && (
        <View
          style={{ flexDirection: "row", alignItems: "center", gap: space[1] }}
        >
          <Weather />
          <AppText variant="small" color="ink-soft">
            {weatherLine(day.weather)}
          </AppText>
        </View>
      )}
      <AppText color="ink-soft">
        {worn.length > 0
          ? `You wore ${listed(pieces)}.`
          : planned
            ? `Planned: ${piecesName(planned.pieces)}.`
            : "Nothing logged for today yet. Logging what you wear keeps wear counts and laundry right."}
      </AppText>
      {worn.length === 0 && planned && reference.data && (
        <View style={{ maxWidth: 320, marginVertical: space[1] }}>
          <PlannedBoard pieces={planned.pieces} reference={reference.data} />
        </View>
      )}
      {worn.length === 0 && !planned && day && day.missing.length > 0 && (
        <Alert>{day.missing.join(" ")}</Alert>
      )}
      {worn.length > 0 && (
        <View style={{ alignSelf: "flex-start", marginTop: space[1] }}>
          <Button
            label="See the wear log"
            variant="secondary"
            onPress={() => router.push("/worn")}
          />
        </View>
      )}
      {worn.length === 0 && (
        <View style={{ alignSelf: "flex-start", marginTop: space[1] }}>
          {planned ? (
            <Button
              label="I wore this"
              loading={wear.isPending}
              disabled={busy}
              onPress={() =>
                wear.mutate(planned.day, {
                  onSuccess: () => toast.success("Marked as worn today"),
                  onError: (error) => toast.error(problemFrom(error).message),
                })
              }
            />
          ) : (
            <Button
              label="Plan my week"
              loading={plan.isPending}
              disabled={busy}
              onPress={() =>
                plan.mutate(undefined, {
                  onError: (error) => toast.error(problemFrom(error).message),
                })
              }
            />
          )}
        </View>
      )}
    </Card>
  );
}

function Weather() {
  const { colors } = useTheme();
  return <CloudSun size={16} color={colors["ink-soft"]} />;
}

/** The planned outfit as a flat lay. */
function PlannedBoard({
  pieces,
  reference,
}: {
  pieces: Parameters<typeof useBoardPieces>[0];
  reference: Reference;
}) {
  return (
    <OutfitBoard
      size="small"
      pieces={useBoardPieces(pieces)}
      {...boardReference(reference)}
    />
  );
}

/** One fact from the insights, a different one each day. */
function OneInsight() {
  const router = useRouter();
  const insights = useInsights();
  const reference = useReference();
  const [day] = useState(() => {
    const now = new Date();
    return Math.floor(
      (now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) /
        86_400_000,
    );
  });
  const data = insights.data;
  if (!data || !reference.data) return null;
  const occasions = new Map(
    reference.data.occasions.map((o) => [o.id, o.name]),
  );
  const seasons = new Map(reference.data.seasons.map((s) => [s.id, s.name]));
  const facts: string[] = [];
  const top = data.most_worn[0];
  if (top) {
    facts.push(
      `Your most worn piece is the ${lowerFirst(top.item.display_name)}: ${top.wears} times.`,
    );
  }
  const best = data.cheapest[0];
  if (best) {
    facts.push(
      `Best value so far: the ${lowerFirst(best.item.display_name)}, at ${formatRupees(best.per_wear)} a wear.`,
    );
  }
  const orphan = data.orphans?.[0];
  if (orphan) {
    facts.push(
      `The ${lowerFirst(orphan.item.display_name)} goes with little. ${orphan.rescue}`,
    );
  }
  const gap = data.coverage?.cells.find((cell) => cell.outfits === 0);
  if (gap) {
    facts.push(
      `No good outfit yet for ${lowerFirst(occasions.get(gap.occasion_id) ?? gap.occasion_id)} in ${lowerFirst(seasons.get(gap.season) ?? gap.season)}.`,
    );
  }
  if (data.needs_price.length > 0) {
    const count = data.needs_price.length;
    facts.push(
      `${count} worn ${count === 1 ? "piece has" : "pieces have"} no price, so there's no cost per wear yet.`,
    );
  }
  if (facts.length === 0) return null;
  return (
    <Card>
      <AppText variant="title" accessibilityRole="header">
        From your insights
      </AppText>
      <AppText>{facts[day % facts.length]}</AppText>
      <View style={{ alignItems: "flex-start" }}>
        <Button
          label="See all insights"
          variant="quiet"
          onPress={() => router.push("/insights")}
        />
      </View>
    </Card>
  );
}

/** Shown once onboarding was skipped, until the person finishes it or says not now. */
function FinishSetup() {
  const { space } = useTheme();
  const router = useRouter();
  const { data: profile } = useProfile();
  const dismiss = useDismissOnboardingReminder();
  if (!profile?.show_onboarding_reminder) return null;

  return (
    <Card>
      <AppText variant="title" accessibilityRole="header">
        Finish setting up WearWise
      </AppText>
      <AppText color="ink-soft">
        Your sizes, style, and budget help WearWise suggest what suits you.
        Every question is optional.
      </AppText>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: space[2],
          marginTop: space[1],
        }}
      >
        <Button
          label="Finish setup"
          onPress={() => router.push("/onboarding")}
        />
        <Button
          label="Not now"
          variant="quiet"
          loading={dismiss.isPending}
          onPress={() =>
            dismiss.mutate(undefined, {
              onError: (error) => toast.error(problemFrom(error).message),
            })
          }
        />
      </View>
    </Card>
  );
}
