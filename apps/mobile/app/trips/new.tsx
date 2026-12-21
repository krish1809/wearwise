import { useNavigation, useRouter } from "expo-router";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { type ApiProblem, problemFrom } from "../../src/api/errors";
import {
  Alert,
  AppText,
  Button,
  Select,
  TextField,
  toast,
} from "../../src/components";
import {
  dayLabel,
  daysBetween,
  isDay,
  isTodayOrLater,
  todayIso,
} from "../../src/lib/dates";
import { ReferenceData } from "../../src/outfits/ReferenceData";
import {
  type ChosenPlace,
  PlaceSearch,
} from "../../src/profile/forms/PlaceSearch";
import type { Reference } from "../../src/profile/profile";
import { useTheme } from "../../src/theme";
import { useCreateTrip } from "../../src/trips/trips";
import { TripScreen } from "../../src/trips/TripScreen";

const MAX_DAYS = 14;

/** Where, when, and what for: the packing list comes from that. */
export default function NewTrip() {
  const router = useRouter();
  return (
    <ReferenceData>
      {(reference) => (
        <TripScreen
          back="Trips"
          onBack={() =>
            router.canGoBack() ? router.back() : router.replace("/trips")
          }
        >
          <AppText variant="heading" accessibilityRole="header">
            Plan a trip
          </AppText>
          <TripForm reference={reference} />
        </TripScreen>
      )}
    </ReferenceData>
  );
}

function TripForm({ reference }: { reference: Reference }) {
  const { space } = useTheme();
  const router = useRouter();
  const navigation = useNavigation();
  const create = useCreateTrip();
  const [place, setPlace] = useState<ChosenPlace | null>(null);
  const [changingPlace, setChangingPlace] = useState(false);
  const [from, setFrom] = useState(() => todayIso());
  const [until, setUntil] = useState(() => todayIso());
  const [occasion, setOccasion] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<ApiProblem | null>(null);
  const start = from.trim();
  const end = until.trim();
  // One more than fits, to tell a trip that's too long.
  const days = daysBetween(start, end, MAX_DAYS + 1);
  const occasions = reference.occasions.map((o) => ({
    value: o.id,
    label: o.name,
  }));

  async function submit() {
    if (create.isPending) return;
    const fields: Record<string, string> = {};
    if (!place) fields.destination = "Find the place you're going to.";
    else if (changingPlace)
      fields.destination = "Find the new place and choose it, or press Cancel.";
    if (!isTodayOrLater(start))
      fields.start_date = "Write a day from today on, as year-month-day.";
    if (!isDay(end)) fields.end_date = "Write a day, as year-month-day.";
    else if (end < start) fields.end_date = "The trip ends before it starts.";
    else if (days.length > MAX_DAYS)
      fields.end_date = `Plan up to ${MAX_DAYS} days at a time.`;
    if (!occasion) fields.occasion_id = "Choose what the days are mostly for.";
    if (!place || !occasion || Object.keys(fields).length > 0) {
      setProblem({
        code: "invalid_input",
        message: "Check the highlighted fields.",
        fields,
      });
      return;
    }
    setProblem(null);
    try {
      const trip = await create.mutateAsync({
        destination: place.label,
        latitude: place.latitude,
        longitude: place.longitude,
        start_date: start,
        end_date: end,
        occasion_id: occasion,
        // Days left out since, by changing the dates, don't count.
        day_occasions: Object.fromEntries(
          Object.entries(overrides).filter(
            ([day, value]) => value && days.includes(day),
          ),
        ),
      });
      toast.success("Packing list ready");
      // They may have gone elsewhere while it was made.
      if (!navigation.isFocused()) return;
      // In place of the form, so going back leads to the trips.
      router.replace({ pathname: "/trips/[id]", params: { id: trip.id } });
    } catch (error) {
      setProblem(problemFrom(error));
    }
  }

  const dayField = {
    keyboardType: "numbers-and-punctuation",
    maxLength: 10,
    autoComplete: "off",
    returnKeyType: "done",
  } as const;

  return (
    <View style={{ gap: space[4] }}>
      <PlaceSearch
        label="Where to"
        hint="For the forecast there. Without one, the trip goes by your weather setting."
        value={place}
        onChange={setPlace}
        onEditing={setChangingPlace}
        error={problem?.fields.destination}
      />
      <TextField
        label="From"
        testID="trip-from"
        hint={`Year-month-day, like ${todayIso()}.`}
        error={problem?.fields.start_date}
        value={from}
        onChangeText={setFrom}
        {...dayField}
      />
      <TextField
        label="Until"
        testID="trip-until"
        hint={`The last day, up to ${MAX_DAYS} days in all.`}
        error={problem?.fields.end_date}
        value={until}
        onChangeText={setUntil}
        {...dayField}
      />
      <Select
        label="What the days are mostly for"
        placeholder="Choose an occasion"
        error={problem?.fields.occasion_id}
        options={occasions}
        value={occasion}
        onChange={setOccasion}
      />
      {days.length > 1 && days.length <= MAX_DAYS && (
        <DifferentDays
          days={days}
          occasions={occasions}
          value={overrides}
          onChange={setOverrides}
        />
      )}
      {problem && <Alert tone="error">{problem.message}</Alert>}
      <Button
        label="Make the packing list"
        loading={create.isPending}
        onPress={() => void submit()}
      />
    </View>
  );
}

/** Days with an occasion of their own, folded away until they're wanted. */
function DifferentDays({
  days,
  occasions,
  value,
  onChange,
}: {
  days: string[];
  occasions: { value: string; label: string }[];
  value: Record<string, string>;
  onChange: (value: Record<string, string>) => void;
}) {
  const { colors, minTarget, space } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: space[2] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: space[1],
          minHeight: minTarget,
        }}
      >
        <AppText variant="label" style={{ flex: 1 }}>
          A day that&apos;s different (a wedding, a meeting)
        </AppText>
        <ChevronDown
          size={20}
          color={colors["ink-soft"]}
          style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}
        />
      </Pressable>
      {open &&
        days.map((day) => (
          <Select
            key={day}
            label={dayLabel(day)}
            accessibilityLabel={`Occasion for ${dayLabel(day)}`}
            options={[{ value: "", label: "Same as the rest" }, ...occasions]}
            value={value[day] ?? ""}
            onChange={(id) => onChange({ ...value, [day]: id })}
          />
        ))}
    </View>
  );
}
