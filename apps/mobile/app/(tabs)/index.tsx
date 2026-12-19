import { useRouter } from "expo-router";
import CloudSun from "lucide-react-native/icons/cloud-sun";
import { useState, useSyncExternalStore } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { problemFrom } from "../../src/api/errors";
import { photoSource } from "../../src/api/photos";
import { useAuth, useUser } from "../../src/auth/AuthProvider";
import { currentAccessToken, onAccessToken } from "../../src/auth/session";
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
  usePlanWeek,
  useWearDay,
  useWearLogsOn,
  useWeek,
} from "../../src/home/today";
import { todayIso } from "../../src/lib/dates";
import { formatRupees } from "../../src/lib/money";
import { listed, lowerFirst, piecesName } from "../../src/lib/text";
import { weatherLine } from "../../src/lib/weather";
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
  const user = useUser();
  const { logOut } = useAuth();
  const [leaving, setLeaving] = useState(false);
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
      </View>
      <Today />
      <OneInsight />
      <FinishSetup />
      {/* Settings, with signing out, arrives in slice 7; until then it lives here. */}
      <View style={{ alignSelf: "flex-start" }}>
        <Button
          label="Log out"
          variant="quiet"
          loading={leaving}
          onPress={() => {
            setLeaving(true);
            // The phone forgets the sign-in even if this fails; the button comes back to retry.
            logOut().catch(() => setLeaving(false));
          }}
        />
      </View>
    </ScrollView>
  );
}

/**
 * Today's weather and what was worn: or the outfit planned for today, with "I wore this"; or,
 * with nothing planned, "Plan my week" (My Week itself arrives in M16).
 */
function Today() {
  const { space } = useTheme();
  const [today] = useState(() => todayIso());
  const logs = useWearLogsOn(today);
  const week = useWeek(today);
  const reference = useReference();
  const plan = usePlanWeek(today);
  const wear = useWearDay(today);

  if (logs.isError || week.isError) {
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
  if (!logs.data || !week.data) {
    return (
      <View accessibilityLabel="Loading today" style={{ gap: space[2] }}>
        <Skeleton height={28} width="40%" />
        <Skeleton height={180} rounded="card" />
      </View>
    );
  }

  const worn = logs.data.logs;
  const pieces = worn.flatMap((log) => log.pieces.map((piece) => piece.name));
  const day = week.data.days[0];
  const planned = day && day.pieces.length > 0 && !day.worn ? day : null;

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
      {worn.length === 0 && (
        <View style={{ alignSelf: "flex-start", marginTop: space[1] }}>
          {planned ? (
            <Button
              label="I wore this"
              loading={wear.isPending}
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

/** The planned outfit as a flat lay; photos carry the current sign-in. */
function PlannedBoard({
  pieces,
  reference,
}: {
  pieces: {
    slot: string;
    item: {
      display_name: string;
      color_primary: string;
      color_hex: string | null;
      photo: { id: string } | null;
    };
  }[];
  reference: Reference;
}) {
  // Renders again when the sign-in is renewed, so the photos ask with the new token.
  const token = useSyncExternalStore(onAccessToken, currentAccessToken);
  return (
    <OutfitBoard
      size="small"
      pieces={pieces.map((piece) => ({
        slot: piece.slot,
        name: piece.item.display_name,
        removed: false,
        item: {
          color_primary: piece.item.color_primary,
          color_hex: piece.item.color_hex,
          // expo-image's source, with its cache key; the board only reads uri and headers.
          photo: piece.item.photo
            ? (photoSource(piece.item.photo.id, "thumb", token) as {
                uri: string;
                headers?: Record<string, string>;
              })
            : null,
        },
      }))}
      slots={reference.slots.map((slot, position) => ({
        ...slot,
        position,
      }))}
      familyHex={new Map(reference.color_families.map((c) => [c.id, c.hex]))}
    />
  );
}

/** One fact from the insights, a different one each day. */
function OneInsight() {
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
