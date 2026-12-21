import Check from "lucide-react-native/icons/check";
import CloudSun from "lucide-react-native/icons/cloud-sun";
import Lock from "lucide-react-native/icons/lock";
import LockOpen from "lucide-react-native/icons/lock-open";
import Shuffle from "lucide-react-native/icons/shuffle";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import { useState } from "react";
import { View } from "react-native";

import { problemFrom } from "../api/errors";
import {
  Alert,
  AppText,
  Button,
  Card,
  OutfitBoard,
  Select,
  SwatchStrip,
  toast,
} from "../components";
import { useWearDay } from "../home/today";
import { dayLabel, todayIso } from "../lib/dates";
import { piecesName } from "../lib/text";
import { weatherLine, weatherSource } from "../lib/weather";
import { boardReference, useBoardPieces } from "../outfits/board";
import { ReasonList } from "../outfits/ReasonList";
import type { Reference } from "../profile/profile";
import { useTheme } from "../theme";
import { SwapSheet } from "./SwapSheet";
import { type DayChange, type PlanDay, useChangeDay } from "./week";

type Props = {
  day: PlanDay;
  start: string;
  reference: Reference;
  /** The occasion this weekday usually has, for the "Usual" choice. */
  usualName: string | null;
};

/** One day of the week: its weather and occasion, the outfit planned, and what to do. */
export function DayCard({ day, start, reference, usualName }: Props) {
  const { colors, space } = useTheme();
  const change = useChangeDay(start);
  const wear = useWearDay(start);
  const [swapping, setSwapping] = useState(false);
  const pieces = useBoardPieces(day.pieces);
  const { slots, familyHex } = boardReference(reference);
  const title = dayLabel(day.day);
  const planned = day.pieces.length > 0;
  const canWear = planned && !day.worn && day.day <= todayIso();
  const eventOccasion = reference.occasions.find(
    (o) => o.id === day.occasion_id,
  )?.name;

  /** Saves a change to the day; answers what went wrong, or null. */
  async function save(changes: DayChange): Promise<string | null> {
    try {
      await change.mutateAsync({ day: day.day, changes });
      return null;
    } catch (error) {
      return problemFrom(error).message;
    }
  }

  async function press(changes: DayChange) {
    const problem = await save(changes);
    if (problem) toast.error(problem);
  }

  return (
    <Card>
      <View
        style={{
          flexDirection: "row",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: space[2],
        }}
      >
        <View style={{ flex: 1 }}>
          <AppText variant="title" accessibilityRole="header">
            {title}
          </AppText>
          <View
            accessible
            accessibilityLabel={`${weatherLine(day.weather)} (${weatherSource(day.weather)})`}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: space[0],
            }}
          >
            <CloudSun size={16} color={colors["ink-soft"]} />
            <AppText variant="small" color="ink-soft" style={{ flex: 1 }}>
              {weatherLine(day.weather)}
            </AppText>
          </View>
        </View>
        <Button
          label={day.locked ? "Locked" : "Lock"}
          accessibilityLabel={day.locked ? `Unlock ${title}` : `Lock ${title}`}
          variant="quiet"
          icon={
            day.locked ? (
              <Lock size={20} color={colors.ink} />
            ) : (
              <LockOpen size={20} color={colors.ink} />
            )
          }
          disabled={!planned || day.worn || change.isPending}
          onPress={() => void press({ locked: !day.locked })}
        />
      </View>

      {day.events.map((event) => (
        <AppText key={event.id} variant="label">
          {event.title}
        </AppText>
      ))}
      <Select
        label="Occasion"
        accessibilityLabel={`Occasion for ${title}`}
        value={day.occasion_source === "chosen" ? (day.occasion_id ?? "") : ""}
        options={[
          {
            value: "",
            label:
              day.occasion_source === "event"
                ? `From the event: ${eventOccasion ?? ""}`
                : usualName
                  ? `Usual: ${usualName}`
                  : "Choose an occasion",
          },
          ...reference.occasions.map(({ id, name }) => ({
            value: id,
            label: name,
          })),
        ]}
        disabled={day.worn || change.isPending}
        onChange={(value) => void press({ occasion_id: value || null })}
      />

      {planned ? (
        <View style={{ gap: space[2] }}>
          <OutfitBoard
            pieces={pieces}
            slots={slots}
            familyHex={familyHex}
            size="small"
          />
          <SwatchStrip pieces={pieces} familyHex={familyHex} />
          <AppText variant="label">{piecesName(day.pieces)}</AppText>
          <ReasonList reasons={day.reasons.slice(0, 3)} />
        </View>
      ) : day.missing.length > 0 ? (
        <Alert>{day.missing.join(" ")}</Alert>
      ) : (
        <AppText variant="small" color="ink-soft">
          Not planned yet.
        </AppText>
      )}

      {day.outdated && (
        <Flag>Planned for a different occasion. Plan again to update it.</Flag>
      )}
      {day.stale && <Flag>A piece has been deleted or archived since.</Flag>}
      {day.unavailable.length > 0 && !day.worn && (
        <Flag>{`Not available right now: ${day.unavailable.join(", ")}.`}</Flag>
      )}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
        {day.worn ? (
          <Button
            label="Worn"
            variant="secondary"
            icon={<Check size={20} color={colors.ink} />}
            disabled
            onPress={() => undefined}
          />
        ) : (
          <>
            {canWear && (
              <Button
                label="I wore this"
                loading={wear.isPending}
                disabled={change.isPending}
                onPress={() =>
                  wear.mutate(day.day, {
                    onSuccess: () => toast.success("Marked as worn"),
                    onError: (error) => toast.error(problemFrom(error).message),
                  })
                }
              />
            )}
            {day.occasion_id && (
              <Button
                label="Swap"
                accessibilityLabel={`Swap the outfit for ${title}`}
                variant="secondary"
                icon={<Shuffle size={20} color={colors.ink} />}
                disabled={wear.isPending}
                onPress={() => setSwapping(true)}
              />
            )}
          </>
        )}
      </View>
      {swapping && (
        <SwapSheet
          day={day.day}
          start={start}
          slots={slots}
          familyHex={familyHex}
          onClose={() => setSwapping(false)}
          onChoose={(itemIds) => save({ item_ids: itemIds })}
        />
      )}
    </Card>
  );
}

function Flag({ children }: { children: string }) {
  const { colors, space } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: space[1] }}>
      <TriangleAlert
        size={16}
        color={colors.consider}
        style={{ marginTop: 2 }}
      />
      <AppText variant="small" color="consider" style={{ flex: 1 }}>
        {children}
      </AppText>
    </View>
  );
}
