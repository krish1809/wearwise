import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { Alert as Confirm, View } from "react-native";

import { ApiRequestError, problemFrom } from "../../src/api/errors";
import {
  Alert,
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorState,
  toast,
} from "../../src/components";
import { dayLabel } from "../../src/lib/dates";
import { listed } from "../../src/lib/text";
import { boardReference } from "../../src/outfits/board";
import { CheckRow } from "../../src/outfits/CheckRow";
import { ReferenceData } from "../../src/outfits/ReferenceData";
import type { Reference } from "../../src/profile/profile";
import { Screen, Waiting } from "../../src/startup/StartGate";
import { useTheme } from "../../src/theme";
import {
  type Trip,
  useDeleteTrip,
  useMarkPacked,
  useReplanTrip,
  useTrip,
} from "../../src/trips/trips";
import { BackScreen } from "../../src/components/BackScreen";
import { DayWeather, PlannedOutfit } from "../../src/week/DayParts";

/** One trip, as on the website: what to pack, and an outfit for every day. */
export default function TripPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const trip = useTrip(id);
  const back = () =>
    router.canGoBack() ? router.back() : router.replace("/trips");

  if (
    trip.error instanceof ApiRequestError &&
    trip.error.problem.code === "trip_not_found"
  ) {
    return (
      <Screen>
        <EmptyState
          title="That trip doesn't exist"
          message="It may have been deleted."
          action={<Button label="Go back" variant="secondary" onPress={back} />}
        />
      </Screen>
    );
  }
  if (trip.isError && !trip.data) {
    return (
      <Screen>
        <ErrorState
          title="Couldn't load this trip"
          message="Check your connection and try again."
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => void trip.refetch()}
            />
          }
        />
      </Screen>
    );
  }
  if (!trip.data) return <Waiting />;
  const { data } = trip;
  return (
    <ReferenceData>
      {(reference) => (
        <BackScreen back="Trips" onBack={back}>
          <Details trip={data} reference={reference} onGone={back} />
        </BackScreen>
      )}
    </ReferenceData>
  );
}

function Details({
  trip,
  reference,
  onGone,
}: {
  trip: Trip;
  reference: Reference;
  onGone: () => void;
}) {
  const { space } = useTheme();
  const navigation = useNavigation();
  const packed = useMarkPacked(trip.id);
  const replan = useReplanTrip(trip.id);
  const remove = useDeleteTrip(trip.id);
  const { familyHex } = boardReference(reference);
  const occasions = new Map(reference.occasions.map((o) => [o.id, o.name]));
  const allPacked =
    trip.items.length > 0 && trip.items.every((row) => row.packed);
  const busy = packed.isPending || replan.isPending || remove.isPending;

  const setPacked = (ids: string[], value: boolean) =>
    packed.mutate(
      { item_ids: ids, packed: value },
      {
        onSuccess: (saved) => {
          // The API packs only what's available, and leaves the rest as it was.
          const left = saved.items.filter(
            (row) => value && !row.packed && ids.includes(row.item.id),
          );
          if (left.length > 0)
            toast.error(
              `Not available to pack: ${listed(left.map((row) => row.item.display_name))}.`,
            );
        },
        onError: (error) => toast.error(problemFrom(error).message),
      },
    );

  function confirmDelete() {
    // The system's own dialog: screen readers and the back button already work with it.
    Confirm.alert(
      "Delete this trip?",
      "Anything still marked packed for it goes back to available.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete trip",
          style: "destructive",
          onPress: () =>
            void remove.mutateAsync().then(
              () => {
                toast.success("Trip deleted");
                // They may have gone elsewhere while it was deleted.
                if (navigation.isFocused()) onGone();
              },
              (error: unknown) => toast.error(problemFrom(error).message),
            ),
        },
      ],
    );
  }

  return (
    <>
      <View style={{ gap: space[0] }}>
        <AppText variant="heading" accessibilityRole="header">
          {trip.destination}
        </AppText>
        <AppText color="ink-soft">
          {`${dayLabel(trip.start_date)} to ${dayLabel(trip.end_date)} · ${trip.days.length} ${trip.days.length === 1 ? "day" : "days"}`}
        </AppText>
      </View>

      <View style={{ gap: space[2] }}>
        <View style={{ gap: space[0] }}>
          <AppText variant="title" accessibilityRole="header">
            A compact packing list
          </AppText>
          <AppText variant="small" color="ink-soft">
            {`${trip.items.length} ${trip.items.length === 1 ? "piece" : "pieces"} to dress every day below. Packed items show as packed in your wardrobe until you unpack them.`}
          </AppText>
        </View>
        {trip.items.length > 0 && (
          <Button
            label={allPacked ? "Unpack all" : "Mark all packed"}
            variant="secondary"
            loading={packed.isPending}
            disabled={busy}
            onPress={() =>
              setPacked(
                trip.items.map((row) => row.item.id),
                !allPacked,
              )
            }
          />
        )}
        <View style={{ gap: space[1] }}>
          {trip.items.map((row) => (
            <CheckRow
              key={row.item.id}
              item={row.item}
              checked={row.packed}
              disabled={busy}
              familyHex={familyHex}
              onPress={() => setPacked([row.item.id], !row.packed)}
            />
          ))}
        </View>
        <Card>
          <AppText variant="label" accessibilityRole="header">
            Also pack
          </AppText>
          <AppText variant="small">
            {`Socks: ${trip.basics.socks} ${trip.basics.socks === 1 ? "pair" : "pairs"}`}
          </AppText>
          <AppText variant="small">{`Underwear: ${trip.basics.innerwear}`}</AppText>
        </Card>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
          <Button
            label="Plan it again"
            variant="secondary"
            loading={replan.isPending}
            disabled={busy}
            onPress={() =>
              replan.mutate(undefined, {
                onSuccess: () => toast.success("Packing list updated"),
                onError: (error) => toast.error(problemFrom(error).message),
              })
            }
          />
          <Button
            label="Delete trip"
            variant="quiet"
            loading={remove.isPending}
            disabled={busy}
            onPress={confirmDelete}
          />
        </View>
      </View>

      <View style={{ gap: space[3] }}>
        <AppText variant="title" accessibilityRole="header">
          Day by day
        </AppText>
        {trip.days.map((day) => (
          <Card key={day.day}>
            <AppText variant="title" accessibilityRole="header">
              {dayLabel(day.day)}
            </AppText>
            <AppText variant="small" color="ink-soft">
              {occasions.get(day.occasion_id) ?? day.occasion_id}
            </AppText>
            <DayWeather weather={day.weather} />
            {day.pieces.length > 0 ? (
              <PlannedOutfit
                pieces={day.pieces}
                reasons={day.reasons.slice(0, 2)}
                reference={reference}
              />
            ) : (
              <Alert>{day.missing.join(" ")}</Alert>
            )}
          </Card>
        ))}
      </View>
    </>
  );
}
