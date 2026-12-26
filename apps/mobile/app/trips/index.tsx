import { useRouter } from "expo-router";
import Luggage from "lucide-react-native/icons/luggage";
import Plus from "lucide-react-native/icons/plus";
import { Pressable, View } from "react-native";

import {
  AppText,
  Button,
  EmptyState,
  ErrorState,
  Skeleton,
} from "../../src/components";
import { dayLabel } from "../../src/lib/dates";
import { useTheme } from "../../src/theme";
import { useTrips } from "../../src/trips/trips";
import { BackScreen } from "../../src/components/BackScreen";

/** Every trip, latest first, as on the website. */
export default function Trips() {
  const router = useRouter();
  const { colors, space } = useTheme();
  const plan = () => router.push("/trips/new");
  return (
    <BackScreen
      back="My Week"
      onBack={() =>
        router.canGoBack() ? router.back() : router.replace("/week")
      }
    >
      <AppText variant="heading" accessibilityRole="header">
        Trips
      </AppText>
      <Button
        label="Plan a trip"
        icon={<Plus size={20} color={colors["on-ink"]} />}
        onPress={plan}
      />
      <View style={{ gap: space[1] }}>
        <List />
      </View>
    </BackScreen>
  );
}

function List() {
  const router = useRouter();
  const { colors, radius, space } = useTheme();
  const trips = useTrips();
  if (trips.isError && !trips.data) {
    return (
      <ErrorState
        title="Couldn't load your trips"
        message="Check your connection and try again."
        action={
          <Button
            label="Try again"
            variant="secondary"
            onPress={() => void trips.refetch()}
          />
        }
      />
    );
  }
  if (!trips.data) {
    return (
      <View
        accessible
        accessibilityLabel="Loading your trips"
        style={{ gap: space[1] }}
      >
        <Skeleton height={72} rounded="card" />
        <Skeleton height={72} rounded="card" />
      </View>
    );
  }
  if (trips.data.length === 0) {
    return (
      <EmptyState
        icon={<Luggage size={32} color={colors["ink-soft"]} />}
        title="No trips yet"
        message="Give the dates and what each day is for, and WearWise makes a compact packing list with an outfit for every day."
      />
    );
  }
  return trips.data.map((trip) => {
    const when = `${dayLabel(trip.start_date)} to ${dayLabel(trip.end_date)}`;
    const count = `${trip.item_count} ${trip.item_count === 1 ? "item" : "items"}`;
    return (
      <Pressable
        key={trip.id}
        accessibilityRole="button"
        accessibilityLabel={`${trip.destination}, ${when}, ${count}`}
        onPress={() =>
          router.push({ pathname: "/trips/[id]", params: { id: trip.id } })
        }
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: space[2],
          padding: space[3],
          borderRadius: radius.card,
          backgroundColor: pressed ? colors.tile : colors.surface,
        })}
      >
        <View style={{ flex: 1 }}>
          <AppText variant="label">{trip.destination}</AppText>
          <AppText variant="small" color="ink-soft">
            {when}
          </AppText>
        </View>
        <AppText variant="small" color="ink-soft">
          {count}
        </AppText>
      </Pressable>
    );
  });
}
