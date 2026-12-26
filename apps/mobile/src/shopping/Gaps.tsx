import Check from "lucide-react-native/icons/check";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { problemFrom } from "../api/errors";
import {
  AppText,
  Button,
  Card,
  ErrorState,
  Skeleton,
  toast,
} from "../components";
import { useTheme } from "../theme";
import { NeedsOccasions } from "./NeedsOccasions";
import { Picture } from "./PieceRow";
import { ShopSheet } from "./ShopSheet";
import { type Staple, useAddStaple, useGaps } from "./shopping";

/** The staples (generic descriptions, not products) that would add the most good outfits. */
export function Gaps() {
  const { space } = useTheme();
  const gaps = useGaps();
  return (
    <View style={{ gap: space[2] }}>
      <View style={{ gap: space[0] }}>
        <AppText variant="title" accessibilityRole="header">
          What would add the most
        </AppText>
        <AppText variant="small" color="ink-soft">
          Common wardrobe staples, not products: each with the good outfits it
          would make where you have few. Find them in any shop.
        </AppText>
      </View>
      {gaps.isError && !gaps.data ? (
        <ErrorState
          title="Couldn't work out your gaps"
          message="Check your connection and try again."
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => void gaps.refetch()}
            />
          }
        />
      ) : !gaps.data ? (
        <View
          accessible
          accessibilityLabel="Working out what would add the most"
        >
          <Skeleton height={96} rounded="card" />
        </View>
      ) : gaps.data.needs_occasions ? (
        <NeedsOccasions />
      ) : gaps.data.gaps.length === 0 ? (
        <AppText variant="small" color="ink-soft">
          {gaps.data.covered
            ? "Every occasion and season you dress for already has plenty of good outfits."
            : "No single staple adds a good outfit where you're short. Check the occasions you dress for in Settings."}
        </AppText>
      ) : (
        gaps.data.gaps.map((gap) => (
          <Card
            key={gap.staples.map((staple) => staple.id).join("+")}
            style={{ gap: space[2] }}
          >
            <AppText variant="small">{gap.reason}</AppText>
            {gap.staples.map((staple) => (
              <StapleRow key={staple.id} staple={staple} />
            ))}
          </Card>
        ))
      )}
    </View>
  );
}

function StapleRow({ staple }: { staple: Staple }) {
  const { colors, minTarget, space } = useTheme();
  const add = useAddStaple();
  const [finding, setFinding] = useState(false);

  async function addStaple() {
    try {
      await add.mutateAsync(staple.id);
      toast.success(`${staple.name} added to your list`);
    } catch (error) {
      toast.error(problemFrom(error).message);
    }
  }

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
      <Picture
        name={staple.name}
        piece={{ color_primary: staple.color, color_hex: staple.hex }}
        familyHex={new Map()}
        size={48}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${staple.name}: find it in shops`}
        onPress={() => setFinding(true)}
        style={{ flex: 1, minHeight: minTarget, justifyContent: "center" }}
      >
        <AppText style={{ textDecorationLine: "underline" }}>
          {staple.name}
        </AppText>
      </Pressable>
      {staple.on_list ? (
        <View
          accessible
          accessibilityLabel={`${staple.name}: on your list`}
          style={{ flexDirection: "row", alignItems: "center", gap: space[0] }}
        >
          <Check size={16} color={colors["ink-soft"]} />
          <AppText variant="small" color="ink-soft">
            On your list
          </AppText>
        </View>
      ) : (
        <Button
          label="Add to list"
          accessibilityLabel={`Add to list: ${staple.name}`}
          variant="secondary"
          loading={add.isPending}
          onPress={() => void addStaple()}
        />
      )}
      {finding && (
        <ShopSheet
          target={{ archetypeId: staple.id }}
          name={staple.name}
          onClose={() => setFinding(false)}
        />
      )}
    </View>
  );
}
