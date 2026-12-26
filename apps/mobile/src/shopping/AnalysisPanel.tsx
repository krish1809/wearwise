import { useRouter } from "expo-router";
import { View } from "react-native";

import { AppText, Card, OutfitBoard } from "../components";
import { formatRupees } from "../lib/money";
import { lowerFirst } from "../lib/text";
import { boardReference, useBoardPieces } from "../outfits/board";
import { ReasonList } from "../outfits/ReasonList";
import type { Reference } from "../profile/profile";
import { useTheme } from "../theme";
import { PieceRow } from "./PieceRow";
import type { Analysis, Candidate } from "./shopping";
import { TryOn } from "./TryOn";
import { VerdictBadge } from "./VerdictBadge";

const MOST_MATCHES = 8;

type Props = { analysis: Analysis; candidate: Candidate; reference: Reference };

/** The verdict, its reasons, and the numbers behind it. */
export function AnalysisPanel({ analysis, candidate, reference }: Props) {
  const { space } = useTheme();
  const { familyHex } = boardReference(reference);
  // An accessory finishes outfits; a core piece makes new ones.
  const core = analysis.kind === "core";
  const matches = analysis.matches.length;

  return (
    <>
      <Card style={{ gap: space[2] }}>
        <AppText variant="small" color="ink-soft" accessibilityRole="header">
          Verdict
        </AppText>
        <VerdictBadge verdict={analysis.verdict} large />
        <ReasonList reasons={analysis.reasons} />
      </Card>

      <Numbers analysis={analysis} candidate={candidate} core={core} />

      {core && <Coverage analysis={analysis} reference={reference} />}

      {core && (
        <TryOn
          // Another kind of thing goes with other pieces.
          key={candidate.slot}
          candidate={candidate}
          reference={reference}
          occasionIds={[
            ...new Set(analysis.cells.map((cell) => cell.occasion_id)),
          ]}
        />
      )}

      {analysis.examples.length > 0 && (
        <View style={{ gap: space[2] }}>
          <AppText variant="title" accessibilityRole="header">
            {core ? "Outfits it would make" : "Outfits it would finish"}
          </AppText>
          {analysis.examples.map((example, index) => (
            <Example
              key={index}
              pieces={example.pieces}
              candidate={candidate}
              reference={reference}
            />
          ))}
        </View>
      )}

      {matches > 0 && (
        <Card>
          <AppText variant="title" accessibilityRole="header">
            {`Goes with ${matches} ${matches === 1 ? "thing" : "things"} you own`}
          </AppText>
          {analysis.matches.slice(0, MOST_MATCHES).map(({ item }) => (
            <Owned key={item.id} item={item} familyHex={familyHex} />
          ))}
          {matches > MOST_MATCHES && (
            <AppText variant="small" color="ink-soft">
              And {matches - MOST_MATCHES} more.
            </AppText>
          )}
        </Card>
      )}

      {analysis.rescued.length > 0 && (
        <Card>
          <AppText variant="title" accessibilityRole="header">
            Gives these more to go with
          </AppText>
          <AppText variant="small" color="ink-soft">
            Pieces in fewer than two good outfits now that would reach two or
            more.
          </AppText>
          {analysis.rescued.map((item) => (
            <Owned key={item.id} item={item} familyHex={familyHex} />
          ))}
        </Card>
      )}
    </>
  );
}

function Owned({
  item,
  familyHex,
}: {
  item: Analysis["rescued"][number];
  familyHex: Map<string, string | null>;
}) {
  const router = useRouter();
  return (
    <PieceRow
      name={item.display_name}
      piece={item}
      familyHex={familyHex}
      onPress={() =>
        router.push({ pathname: "/item/[id]", params: { id: item.id } })
      }
    />
  );
}

function Numbers({
  analysis,
  candidate,
  core,
}: {
  analysis: Analysis;
  candidate: Candidate;
  core: boolean;
}) {
  const { space } = useTheme();
  const { closest, projected, usual_spend: usual } = analysis;
  const facts: [string, string][] = [
    [
      core ? "New good outfits" : "Good outfits it finishes",
      String(analysis.new_outfits),
    ],
  ];
  if (analysis.cost_per_new_outfit !== null)
    facts.push([
      "Cost per new outfit",
      formatRupees(analysis.cost_per_new_outfit),
    ]);
  if (closest)
    facts.push([
      "Closest you own",
      `${closest.display_name}, ${Math.round(analysis.redundancy * 100)}% alike`,
    ]);
  if (usual !== null && candidate.price !== null)
    facts.push([
      "Your usual spend",
      `${formatRupees(usual)}: ${analysis.within_budget ? "within it" : "this costs more"}`,
    ]);
  if (projected)
    facts.push([
      "Cost per wear (estimate)",
      `About ${formatRupees(projected.per_wear)}, if you wear it as often as your other ${projected.similar === 1 ? "one" : projected.similar} like it (about ${projected.wears_a_year} times a year)`,
    ]);
  return (
    <Card style={{ gap: space[2] }}>
      <AppText variant="title" accessibilityRole="header">
        The numbers
      </AppText>
      {facts.map(([term, value]) => (
        <View key={term} accessible accessibilityLabel={`${term}: ${value}`}>
          <AppText variant="small" color="ink-soft">
            {term}
          </AppText>
          <AppText variant="label">{value}</AppText>
        </View>
      ))}
    </Card>
  );
}

const shown = (outfits: number) =>
  outfits === 0 ? "None" : outfits >= 10 ? "10+" : String(outfits);

/** Good outfits now and with it: a block for each occasion, a line for each season. */
function Coverage({
  analysis,
  reference,
}: {
  analysis: Analysis;
  reference: Reference;
}) {
  const { colors, radius, space } = useTheme();
  const occasions = [...new Set(analysis.cells.map((c) => c.occasion_id))];
  const names = new Map(reference.occasions.map((o) => [o.id, o.name]));
  const seasons = new Map(reference.seasons.map((s) => [s.id, s.name]));
  return (
    <Card style={{ gap: space[2] }}>
      <AppText variant="title" accessibilityRole="header">
        Where it adds outfits
      </AppText>
      <AppText variant="small" color="ink-soft">
        Good outfits now, and with it. Gaps (“None”) and thin spots count for
        most; past ten, more add nothing.
      </AppText>
      {occasions.map((occasion) => (
        <View key={occasion} style={{ gap: space[0] }}>
          <AppText variant="smallLabel">
            {names.get(occasion) ?? occasion}
          </AppText>
          {analysis.cells
            .filter((cell) => cell.occasion_id === occasion)
            .map(({ season, before, added }) => {
              const grows = added > 0 && before < 10;
              const name = seasons.get(season) ?? season;
              return (
                <View
                  key={season}
                  accessible
                  accessibilityLabel={`${name}: ${shown(before)}${grows ? ` to ${shown(before + added)}` : ""}`}
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    paddingHorizontal: space[2],
                    paddingVertical: space[1],
                    borderRadius: radius.control,
                    borderWidth: 1,
                    borderColor: grows ? colors.denim : colors.tile,
                    backgroundColor: colors.tile,
                  }}
                >
                  <AppText variant="small">{name}</AppText>
                  <AppText variant={grows ? "smallLabel" : "small"}>
                    {grows
                      ? `${shown(before)} → ${shown(before + added)}`
                      : shown(before)}
                  </AppText>
                </View>
              );
            })}
        </View>
      ))}
    </Card>
  );
}

function Example({
  pieces,
  candidate,
  reference,
}: {
  pieces: Analysis["examples"][number]["pieces"];
  candidate: Candidate;
  reference: Reference;
}) {
  const { space } = useTheme();
  const board = useBoardPieces(
    pieces.map(({ item }) => ({
      slot: item?.slot ?? candidate.slot,
      item: item ?? candidate,
    })),
  );
  return (
    <View style={{ gap: space[0] }}>
      <OutfitBoard size="small" pieces={board} {...boardReference(reference)} />
      <AppText variant="small" color="ink-soft">
        {pieces
          .map(({ item }) =>
            item
              ? item.display_name
              : `this ${lowerFirst(candidate.display_name)}`,
          )
          .join(", ")}
      </AppText>
    </View>
  );
}
