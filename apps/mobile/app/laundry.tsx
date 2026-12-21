import { useRouter } from "expo-router";
import Check from "lucide-react-native/icons/check";
import WashingMachine from "lucide-react-native/icons/washing-machine";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { problemFrom } from "../src/api/errors";
import {
  AppText,
  BackLink,
  Button,
  EmptyState,
  ErrorState,
  Skeleton,
  toast,
} from "../src/components";
import { boardReference } from "../src/outfits/board";
import { ItemThumb } from "../src/outfits/ItemThumb";
import { listed } from "../src/lib/text";
import { ReferenceData } from "../src/outfits/ReferenceData";
import { useTheme } from "../src/theme";
import { type Laundry, useLaundry, useLaundryDone } from "../src/week/week";

/** What's in the wash or due one, as on the website; "Laundry done" makes it clean again. */
export default function LaundryPage() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { space } = useTheme();
  return (
    <ReferenceData>
      {(reference) => (
        // The scroll area starts below the status bar, so nothing passes behind the clock.
        <View style={{ flex: 1, paddingTop: insets.top }}>
          <ScrollView
            contentContainerStyle={{
              padding: space[4],
              paddingTop: space[2],
              paddingBottom: insets.bottom + space[5],
              gap: space[4],
              width: "100%",
              maxWidth: 720,
              alignSelf: "center",
            }}
          >
            <BackLink
              label="My Week"
              accessibilityLabel="Back to My Week"
              onPress={() =>
                router.canGoBack() ? router.back() : router.replace("/week")
              }
            />
            <View style={{ gap: space[0] }}>
              <AppText variant="heading" accessibilityRole="header">
                Laundry
              </AppText>
              <AppText color="ink-soft">
                What&apos;s in the wash, and what you&apos;ve worn as often as
                it goes between washes. The plan leaves these out until
                they&apos;re clean.
              </AppText>
            </View>
            <Wash familyHex={boardReference(reference).familyHex} />
          </ScrollView>
        </View>
      )}
    </ReferenceData>
  );
}

function Wash({ familyHex }: { familyHex: Map<string, string | null> }) {
  const { colors, space } = useTheme();
  const laundry = useLaundry();
  const done = useLaundryDone();
  const [ticked, setTicked] = useState<string[]>([]);

  if (laundry.isError && !laundry.data) {
    return (
      <ErrorState
        title="Couldn't load the laundry"
        message="Check your connection and try again."
        action={
          <Button
            label="Try again"
            variant="secondary"
            onPress={() => void laundry.refetch()}
          />
        }
      />
    );
  }
  if (!laundry.data) {
    return (
      <View
        accessible
        accessibilityLabel="Loading the laundry"
        style={{ gap: space[1] }}
      >
        <Skeleton height={72} rounded="card" />
        <Skeleton height={72} rounded="card" />
        <Skeleton height={72} rounded="card" />
      </View>
    );
  }
  const { items } = laundry.data;
  if (items.length === 0) {
    return (
      <EmptyState
        icon={<WashingMachine size={32} color={colors["ink-soft"]} />}
        title="Nothing needs washing"
        message="Everything you've worn still has wears left before a wash."
      />
    );
  }
  const all = items.map((row) => row.item.id);
  // An item can leave the list while it's ticked, washed from its own page.
  const chosen = ticked.filter((id) => all.includes(id));

  async function finish(ids: string[]) {
    try {
      const left = await done.mutateAsync(ids);
      // Others may have been ticked while this was saved.
      setTicked((now) => now.filter((id) => !ids.includes(id)));
      // The wash is dated by the server's day, which can still be yesterday here. A wear logged
      // for today then counts after it.
      const due = left.items.filter((row) => ids.includes(row.item.id));
      const clean = ids.length - due.length;
      if (clean > 0)
        toast.success(
          clean === 1
            ? "1 item is clean again"
            : `${clean} items are clean again`,
        );
      if (due.length > 0)
        toast.error(
          `Still due a wash: ${listed(due.map((row) => row.item.display_name))}. Something worn today can be washed later today.`,
        );
    } catch (error) {
      toast.error(problemFrom(error).message);
    }
  }

  return (
    <>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
        <Button
          label={
            chosen.length > 0
              ? `Laundry done for ${chosen.length}`
              : "Laundry done for selected"
          }
          disabled={chosen.length === 0 || done.isPending}
          onPress={() => void finish(chosen)}
        />
        <Button
          label="All clean"
          variant="secondary"
          loading={done.isPending}
          onPress={() => void finish(all)}
        />
      </View>
      <View style={{ gap: space[1] }}>
        {items.map((row) => (
          <Row
            key={row.item.id}
            row={row}
            on={chosen.includes(row.item.id)}
            familyHex={familyHex}
            onPress={() =>
              setTicked(
                chosen.includes(row.item.id)
                  ? chosen.filter((id) => id !== row.item.id)
                  : [...chosen, row.item.id],
              )
            }
          />
        ))}
      </View>
      <AppText variant="small" color="ink-soft">
        To change how many wears something goes between washes, edit the item.
      </AppText>
    </>
  );
}

function Row({
  row,
  on,
  familyHex,
  onPress,
}: {
  row: Laundry["items"][number];
  on: boolean;
  familyHex: Map<string, string | null>;
  onPress: () => void;
}) {
  const { colors, radius, space } = useTheme();
  const router = useRouter();
  const { item } = row;
  const why = row.in_laundry
    ? "In the laundry"
    : `Worn ${row.wears_since_wash} of ${row.wears_before_wash} times since its last wash`;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        borderRadius: radius.card,
        backgroundColor: colors.surface,
      }}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="checkbox"
        accessibilityLabel={`${item.display_name}, ${why}`}
        accessibilityState={{ checked: on }}
        style={({ pressed }) => ({
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          gap: space[2],
          padding: space[2],
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 6,
            borderWidth: on ? 0 : 1,
            borderColor: colors["line-strong"],
            backgroundColor: on ? colors.denim : colors.surface,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {on && <Check size={16} color={colors["on-ink"]} />}
        </View>
        <ItemThumb item={item} familyHex={familyHex} size={56} />
        <View style={{ flex: 1 }}>
          <AppText variant="label">{item.display_name}</AppText>
          <AppText variant="small" color="ink-soft">
            {why}
          </AppText>
        </View>
      </Pressable>
      <Button
        label="Item"
        accessibilityLabel={`Open ${item.display_name}`}
        variant="quiet"
        onPress={() =>
          router.push({ pathname: "/item/[id]", params: { id: item.id } })
        }
      />
    </View>
  );
}
