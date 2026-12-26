import { useState } from "react";
import { View } from "react-native";

import { problemFrom } from "../api/errors";
import { AppText, Button, Card, OutfitBoard, Select } from "../components";
import { boardReference, useBoardPieces } from "../outfits/board";
import type { ChosenItem } from "../outfits/ItemThumb";
import { PieceTray } from "../outfits/PieceTray";
import { ScoreMeter } from "../outfits/ScoreMeter";
import type { Reference } from "../profile/profile";
import { useTheme } from "../theme";
import { type Candidate, useTry } from "./shopping";

/**
 * "What if": put the candidate with pieces the person owns and see that outfit's score, as if
 * they'd bought it. Nothing is saved.
 */
export function TryOn({
  candidate,
  reference,
  occasionIds,
}: {
  candidate: Candidate;
  reference: Reference;
  occasionIds: string[];
}) {
  const { space } = useTheme();
  const [chosen, setChosen] = useState<Record<string, ChosenItem>>({});
  const [occasion, setOccasion] = useState(occasionIds[0] ?? "");
  const items = Object.values(chosen);
  const ids = items.map((item) => item.id);
  const tried = useTry(candidate.id, ids, occasion || null);
  const pieces = useBoardPieces([
    { slot: candidate.slot, item: candidate },
    ...items.map((item) => ({ slot: item.slot, item })),
  ]);
  const board = boardReference(reference);
  // A one-piece goes with footwear and layers; anything else, with the other separates.
  const clashes =
    candidate.slot === "one_piece"
      ? ["top", "bottom", "one_piece"]
      : ["one_piece"];
  const others = reference.slots.filter(
    (slot) =>
      slot.role === "core" &&
      slot.id !== candidate.slot &&
      !clashes.includes(slot.id),
  );
  const occasions = reference.occasions.filter((o) =>
    occasionIds.includes(o.id),
  );

  return (
    <Card style={{ gap: space[2] }}>
      <AppText variant="title" accessibilityRole="header">
        Try it with your pieces
      </AppText>
      <AppText variant="small" color="ink-soft">
        Put it with things you own and see how that outfit scores, as if
        you&apos;d bought it.
      </AppText>
      <OutfitBoard size="small" pieces={pieces} {...board} />
      {occasions.length > 0 && (
        <Select
          label="For"
          options={occasions.map((o) => ({ value: o.id, label: o.name }))}
          value={occasion}
          onChange={setOccasion}
        />
      )}
      {ids.length === 0 ? (
        <AppText variant="small" color="ink-soft">
          Add a piece or two below.
        </AppText>
      ) : tried.isError ? (
        <View style={{ gap: space[1], alignItems: "flex-start" }}>
          <AppText variant="small" color="skip" accessibilityRole="alert">
            {problemFrom(tried.error).message}
          </AppText>
          <Button
            label="Try again"
            variant="secondary"
            onPress={() => void tried.refetch()}
          />
        </View>
      ) : tried.data?.complete && tried.data.score !== null ? (
        <ScoreMeter
          score={tried.data.score}
          good={Boolean(tried.data.good)}
          reasons={tried.data.reasons}
        />
      ) : (
        <AppText
          variant="small"
          color="ink-soft"
          accessibilityLiveRegion="polite"
        >
          {tried.data?.message ?? "Checking…"}
        </AppText>
      )}
      {ids.length > 0 && (
        <View style={{ alignItems: "flex-start" }}>
          <Button
            label="Start again"
            variant="secondary"
            onPress={() => setChosen({})}
          />
        </View>
      )}
      <PieceTray
        slots={others}
        chosenIds={ids}
        familyHex={board.familyHex}
        chosenLabel="With it"
        hint="Press a piece to add it; press it again to take it out."
        onAdd={(item) =>
          setChosen((current) => ({ ...current, [item.slot]: item }))
        }
        onRemove={(item) => setChosen(({ [item.slot]: _out, ...rest }) => rest)}
      />
    </Card>
  );
}
