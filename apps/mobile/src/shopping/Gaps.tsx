import { View } from "react-native";

import { AppText, Button, Card, ErrorState, Skeleton } from "../components";
import { useTheme } from "../theme";
import { NeedsOccasions } from "./NeedsOccasions";
import { useGaps } from "./shopping";
import { StapleRow } from "./StapleRow";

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
              <StapleRow key={staple.id} staple={staple} live />
            ))}
          </Card>
        ))
      )}
    </View>
  );
}
