import { useLocalSearchParams, useRouter } from "expo-router";
import { View } from "react-native";

import { problemFrom } from "../../src/api/errors";
import {
  AppText,
  Button,
  Card,
  ErrorState,
  OutfitBoard,
  Skeleton,
} from "../../src/components";
import { BackScreen } from "../../src/components/BackScreen";
import { type CellOutfit, useCoverageCell } from "../../src/insights/insights";
import { boardReference, useBoardPieces } from "../../src/outfits/board";
import { ReferenceData } from "../../src/outfits/ReferenceData";
import type { Reference } from "../../src/profile/profile";
import { StapleRow } from "../../src/shopping/StapleRow";
import { useTheme } from "../../src/theme";

/** One square of the coverage map, opened: its good outfits, or what's missing and would help. */
export default function CoverageCell() {
  const { occasion, season } = useLocalSearchParams<{
    occasion: string;
    season: string;
  }>();
  const router = useRouter();
  const { space } = useTheme();
  const found = useCoverageCell(occasion, season);
  const cell = found.data;
  // Read here, not only inside: a failure before the reference lists are in would go unseen.
  const failed = found.isError && !cell;
  return (
    <ReferenceData>
      {(reference) => {
        const name =
          reference.occasions.find((o) => o.id === occasion)?.name ?? occasion;
        const when =
          reference.seasons.find((s) => s.id === season)?.name ?? season;
        return (
          <BackScreen
            back="Insights"
            onBack={() =>
              router.canGoBack() ? router.back() : router.replace("/insights")
            }
          >
            <View>
              <AppText variant="heading" accessibilityRole="header">
                {`${name}, ${when.toLowerCase()}`}
              </AppText>
              <AppText color="ink-soft">
                Good outfits from everything you own, as if it were all clean.
              </AppText>
            </View>
            {failed ? (
              <ErrorState
                title="Couldn't load these outfits"
                message={problemFrom(found.error).message}
                action={
                  <Button
                    label="Try again"
                    variant="secondary"
                    onPress={() => void found.refetch()}
                  />
                }
              />
            ) : !cell ? (
              <View accessible accessibilityLabel="Loading the outfits">
                <Skeleton height={160} rounded="card" />
              </View>
            ) : cell.outfits.length > 0 ? (
              <Outfits outfits={cell.outfits} reference={reference} />
            ) : (
              <>
                <AppText variant="label">No good outfit here yet.</AppText>
                {cell.missing.map((text) => (
                  <AppText key={text}>{`• ${text}`}</AppText>
                ))}
                {cell.closest.length > 0 && (
                  <>
                    <AppText variant="small" color="ink-soft">
                      The closest, not quite good enough to count:
                    </AppText>
                    <Outfits outfits={cell.closest} reference={reference} />
                  </>
                )}
                {cell.staples.length > 0 && (
                  <Card style={{ gap: space[2] }}>
                    <AppText variant="title" accessibilityRole="header">
                      What would help
                    </AppText>
                    {cell.staples.map((staple) => (
                      <StapleRow key={staple.id} staple={staple} />
                    ))}
                  </Card>
                )}
              </>
            )}
          </BackScreen>
        );
      }}
    </ReferenceData>
  );
}

function Outfits({
  outfits,
  reference,
}: {
  outfits: CellOutfit[];
  reference: Reference;
}) {
  const { space } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "space-between",
        rowGap: space[3],
      }}
    >
      {outfits.map((outfit) => (
        <Outfit
          key={outfit.items.map((item) => item.id).join("+")}
          outfit={outfit}
          reference={reference}
        />
      ))}
    </View>
  );
}

function Outfit({
  outfit,
  reference,
}: {
  outfit: CellOutfit;
  reference: Reference;
}) {
  const { space } = useTheme();
  const pieces = useBoardPieces(
    outfit.items.map((item) => ({ slot: item.slot, item })),
  );
  return (
    <View style={{ width: "48%", gap: space[0] }}>
      <OutfitBoard
        size="small"
        pieces={pieces}
        {...boardReference(reference)}
      />
      <AppText variant="small" color="ink-soft">
        {outfit.items.map((item) => item.display_name).join(", ")}
      </AppText>
    </View>
  );
}
