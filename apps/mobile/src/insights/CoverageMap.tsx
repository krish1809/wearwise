import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";

import { AppText, Card } from "../components";
import type { Reference } from "../profile/profile";
import { useTheme } from "../theme";
import type { Insights } from "./insights";

/** How many good outfits there are for each occasion and season; a square opens its outfits. */
export function CoverageMap({
  coverage,
  reference,
}: {
  coverage: NonNullable<Insights["coverage"]>;
  reference: Reference;
}) {
  const { colors, minTarget, radius, space } = useTheme();
  const router = useRouter();
  const occasions = new Map(reference.occasions.map((o) => [o.id, o.name]));
  const seasons = new Map(reference.seasons.map((s) => [s.id, s.name]));
  const cells = new Map(
    coverage.cells.map((cell) => [`${cell.occasion_id}:${cell.season}`, cell]),
  );
  return (
    <Card style={{ gap: space[3] }}>
      <View>
        <AppText variant="title" accessibilityRole="header">
          Good outfits by occasion and season
        </AppText>
        <AppText variant="small" color="ink-soft">
          Different outfits that score well. “None” is a gap. Press a square to
          see its outfits, or what&apos;s missing.
        </AppText>
      </View>
      {coverage.occasion_ids.map((occasion) => {
        const occasionName = occasions.get(occasion) ?? occasion;
        return (
          <View key={occasion} style={{ gap: space[0] }}>
            <AppText variant="smallLabel">{occasionName}</AppText>
            <View style={{ flexDirection: "row", gap: space[0] }}>
              {coverage.seasons.map((season) => {
                const cell = cells.get(`${occasion}:${season}`);
                const count = cell?.outfits ?? 0;
                const shown =
                  count === 0 ? "None" : cell?.capped ? "10+" : String(count);
                const seasonName = seasons.get(season) ?? season;
                return (
                  <Pressable
                    key={season}
                    accessibilityRole="button"
                    accessibilityLabel={`${occasionName}, ${seasonName}: ${count === 0 ? "no good outfits" : `${shown} good ${count === 1 ? "outfit" : "outfits"}`}`}
                    onPress={() =>
                      router.push({
                        pathname: "/insights/coverage",
                        params: { occasion, season },
                      })
                    }
                    style={({ pressed }) => ({
                      flex: 1,
                      minHeight: minTarget,
                      alignItems: "center",
                      justifyContent: "center",
                      paddingVertical: space[1],
                      borderRadius: radius.control,
                      borderWidth: 1,
                      borderColor: pressed
                        ? colors["line-strong"]
                        : colors.line,
                      backgroundColor: count === 0 ? colors.paper : colors.tile,
                    })}
                  >
                    <AppText variant="label">{shown}</AppText>
                    <AppText variant="caption" color="ink-soft">
                      {seasonName}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>
        );
      })}
    </Card>
  );
}
