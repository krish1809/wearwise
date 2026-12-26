import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { problemFrom } from "../../src/api/errors";
import {
  AppText,
  Button,
  Card,
  ErrorState,
  FilterChip,
  Skeleton,
} from "../../src/components";
import { BackScreen } from "../../src/components/BackScreen";
import { formatRupees } from "../../src/lib/money";
import { toggle } from "../../src/profile/profile";
import { NeedsOccasions } from "../../src/shopping/NeedsOccasions";
import {
  type Compared,
  needsOccasions,
  useCandidates,
  useCompare,
} from "../../src/shopping/shopping";
import { verdictLabel } from "../../src/shopping/VerdictBadge";
import { useTheme } from "../../src/theme";

const MOST = 4;

const MEASURES: { label: string; value: (entry: Compared) => string }[] = [
  { label: "Verdict", value: ({ analysis }) => verdictLabel(analysis.verdict) },
  {
    label: "New good outfits",
    value: ({ analysis }) =>
      analysis.kind === "core"
        ? String(analysis.new_outfits)
        : `Finishes ${analysis.new_outfits}`,
  },
  {
    label: "Occasions and seasons where you're short that it helps",
    value: ({ analysis: { cells } }) => {
      const helped = cells.filter(
        (cell) => cell.added > 0 && cell.before < 10,
      ).length;
      return helped ? `${helped} of ${cells.length}` : "None";
    },
  },
  {
    label: "Price",
    value: ({ candidate }) =>
      candidate.price === null ? "Not given" : formatRupees(candidate.price),
  },
  {
    label: "Cost per new outfit",
    value: ({ analysis }) =>
      analysis.cost_per_new_outfit === null
        ? "Not known"
        : formatRupees(analysis.cost_per_new_outfit),
  },
  {
    label: "Closest you own",
    value: ({ analysis }) =>
      analysis.closest
        ? `${analysis.closest.display_name}, ${Math.round(analysis.redundancy * 100)}% alike`
        : "Nothing like it",
  },
  {
    label: "Goes with",
    value: ({ analysis: { matches } }) =>
      `${matches.length} ${matches.length === 1 ? "thing" : "things"} you own`,
  },
  { label: "Why", value: ({ analysis }) => analysis.reasons[0]?.text ?? "" },
];

/**
 * Two to four things from the list, measure by measure. A phone is too narrow for the website's
 * columns, so they're chosen here and stand under each other.
 */
export default function Compare() {
  const router = useRouter();
  const { space } = useTheme();
  const candidates = useCandidates();
  const [chosen, setChosen] = useState<string[]>([]);
  const [asked, setAsked] = useState<string[]>([]);
  const rows = (candidates.data?.candidates ?? []).filter(
    (row) => row.status !== "purchased",
  );
  // One that was deleted or bought from here isn't a choice any more.
  const listed = (id: string) => rows.some((row) => row.id === id);
  const picked = chosen.filter(listed);
  const compare = useCompare(asked.filter(listed));

  return (
    <BackScreen
      back="Shopping"
      onBack={() =>
        router.canGoBack() ? router.back() : router.replace("/shopping")
      }
    >
      <View>
        <AppText variant="heading" accessibilityRole="header">
          Side by side
        </AppText>
        <AppText color="ink-soft">
          Choose two to four things on your shopping list to compare.
        </AppText>
      </View>
      {candidates.isError && !candidates.data ? (
        <ErrorState
          title="Couldn't load your shopping list"
          message="Check your connection and try again."
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => void candidates.refetch()}
            />
          }
        />
      ) : !candidates.data ? (
        <View accessible accessibilityLabel="Loading your shopping list">
          <Skeleton height={96} rounded="card" />
        </View>
      ) : (
        <>
          <View
            style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}
          >
            {rows.map((row) => (
              <FilterChip
                key={row.id}
                label={row.display_name}
                selected={picked.includes(row.id)}
                disabled={picked.length >= MOST && !picked.includes(row.id)}
                onPress={() => setChosen(toggle(picked, row.id))}
              />
            ))}
          </View>
          <Button
            label="Compare"
            disabled={picked.length < 2}
            loading={compare.isLoading}
            onPress={() => setAsked(picked)}
          />
        </>
      )}
      {needsOccasions(compare.error) ? (
        <NeedsOccasions />
      ) : compare.data ? (
        <>
          {MEASURES.map(({ label, value }) => (
            <Card key={label}>
              <AppText variant="smallLabel" accessibilityRole="header">
                {label}
              </AppText>
              {compare.data.candidates.map((entry) => (
                <View
                  key={entry.candidate.id}
                  accessible
                  accessibilityLabel={`${entry.candidate.display_name}: ${value(entry)}`}
                  style={{ flexDirection: "row", gap: space[2] }}
                >
                  <AppText variant="small" color="ink-soft" style={{ flex: 2 }}>
                    {entry.candidate.display_name}
                  </AppText>
                  <AppText variant="small" style={{ flex: 3 }}>
                    {value(entry)}
                  </AppText>
                </View>
              ))}
            </Card>
          ))}
          {compare.data.candidates.map(({ candidate }) => (
            <Button
              key={candidate.id}
              label={`Open ${candidate.display_name}`}
              variant="secondary"
              onPress={() =>
                router.push({
                  pathname: "/shopping/[id]",
                  params: { id: candidate.id },
                })
              }
            />
          ))}
        </>
      ) : compare.isError ? (
        <ErrorState
          title="Couldn't compare these"
          message={problemFrom(compare.error).message}
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => void compare.refetch()}
            />
          }
        />
      ) : null}
    </BackScreen>
  );
}
