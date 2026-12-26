import { useRouter } from "expo-router";
import { Alert as Confirm, Pressable, View } from "react-native";
import Svg, { Rect } from "react-native-svg";

import { problemFrom } from "../api/errors";
import { AppText, Button, Card, Skeleton, toast } from "../components";
import { dayLabel } from "../lib/dates";
import { ItemThumb } from "../outfits/ItemThumb";
import { useTheme } from "../theme";
import {
  type Challenge,
  useChallenge,
  useStartChallenge,
  useStopChallenge,
} from "./insights";

type Running = NonNullable<Challenge["challenge"]>;

/** "today", "yesterday", or "Mon 12 Oct", for after "since". */
function since(iso: string): string {
  const label = dayLabel(iso);
  return label === "Today" || label === "Yesterday"
    ? label.toLowerCase()
    : label;
}

/**
 * Wear what you own: try to wear every piece at least once in 60 days. Progress is counted
 * from the wear log, nothing else.
 */
export function ChallengeCard({
  familyHex,
}: {
  familyHex: Map<string, string | null>;
}) {
  const { space } = useTheme();
  const challenge = useChallenge();
  const start = useStartChallenge();
  const begin = () =>
    start.mutate(undefined, {
      onError: (error) => toast.error(problemFrom(error).message),
    });

  if (!challenge.data) {
    return challenge.isError ? null : (
      <View accessible accessibilityLabel="Loading the challenge">
        <Skeleton height={144} rounded="card" />
      </View>
    );
  }
  const running = challenge.data.challenge;
  return (
    <Card style={{ gap: space[2] }}>
      <AppText variant="title" accessibilityRole="header">
        Wear what you own
      </AppText>
      {running ? (
        <Progress
          running={running}
          familyHex={familyHex}
          onRestart={begin}
          restarting={start.isPending}
        />
      ) : (
        <>
          <AppText variant="small" color="ink-soft">
            {`For ${challenge.data.days} days, try to wear every piece you own at least once. Progress comes from what you log as worn.`}
          </AppText>
          <Button
            label="Start the challenge"
            loading={start.isPending}
            onPress={begin}
          />
        </>
      )}
    </Card>
  );
}

function Progress({
  running,
  familyHex,
  onRestart,
  restarting,
}: {
  running: Running;
  familyHex: Map<string, string | null>;
  onRestart: () => void;
  restarting: boolean;
}) {
  const { colors, space } = useTheme();
  const router = useRouter();
  const stop = useStopChallenge();
  const share = running.total ? running.worn / running.total : 0;
  const more = running.unworn_count - running.unworn.length;
  const end = () =>
    stop.mutate(undefined, {
      onError: (error) => toast.error(problemFrom(error).message),
    });

  return (
    <>
      <AppText variant="small" color="ink-soft">
        {running.finished
          ? `Finished ${dayLabel(running.ends_on)}. You wore ${running.worn} of ${running.total} pieces in ${running.days} days.`
          : `Day ${running.day} of ${running.days} · ends ${dayLabel(running.ends_on)}`}
      </AppText>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Pieces worn"
        accessibilityValue={{
          min: 0,
          max: running.total,
          now: running.worn,
          text: `${running.worn} of ${running.total}`,
        }}
      >
        <Svg width="100%" height={8}>
          <Rect width="100%" height={8} rx={4} fill={colors.tile} />
          <Rect
            width={`${share * 100}%`}
            height={8}
            rx={4}
            fill={colors.clay}
          />
        </Svg>
      </View>
      <AppText variant="small">
        {`${running.worn} of ${running.total} pieces worn since ${since(running.started_on)}`}
      </AppText>
      {running.unworn_count === 0 ? (
        <AppText variant="label">Every piece has been worn. Well done.</AppText>
      ) : (
        <>
          <AppText variant="smallLabel" accessibilityRole="header">
            {running.finished ? "Never worn in the challenge" : "Not worn yet"}
          </AppText>
          <View
            style={{ flexDirection: "row", flexWrap: "wrap", gap: space[1] }}
          >
            {running.unworn.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={item.display_name}
                onPress={() =>
                  router.push({
                    pathname: "/item/[id]",
                    params: { id: item.id },
                  })
                }
              >
                <ItemThumb item={item} familyHex={familyHex} size={56} />
              </Pressable>
            ))}
          </View>
          {more > 0 && (
            <AppText variant="small" color="ink-soft">
              {`and ${more} more`}
            </AppText>
          )}
        </>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[1] }}>
        {running.finished ? (
          <Button
            label="Start again"
            variant="secondary"
            loading={restarting}
            onPress={onRestart}
          />
        ) : (
          <Button
            label="Log what I wore"
            variant="secondary"
            onPress={() => router.push("/worn/new")}
          />
        )}
        <Button
          label={running.finished ? "Close it" : "Stop"}
          accessibilityLabel={
            running.finished ? "Close the challenge" : "Stop the challenge"
          }
          variant="quiet"
          loading={stop.isPending}
          onPress={() =>
            running.finished
              ? end()
              : Confirm.alert(
                  "Stop the challenge?",
                  "Your wear log stays as it is; only the challenge ends. You can start a new one any time.",
                  [
                    { text: "Keep going", style: "cancel" },
                    { text: "Stop", style: "destructive", onPress: end },
                  ],
                )
          }
        />
      </View>
    </>
  );
}
