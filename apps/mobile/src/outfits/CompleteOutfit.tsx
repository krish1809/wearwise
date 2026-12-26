import { useState } from "react";
import { Modal, Platform, View } from "react-native";

import { problemFrom } from "../api/errors";
import {
  Alert,
  AppText,
  Button,
  OutfitBoard,
  SheetContent,
  Skeleton,
  type SlotInfo,
  SwatchStrip,
} from "../components";
import { useTheme } from "../theme";
import { useBoardPieces } from "./board";
import { ReasonList } from "./ReasonList";
import {
  type Suggestion,
  type Suggestions,
  suggestionName,
  useSuggest,
} from "./suggestions";

const COUNT = 4;

type Props = {
  /** The pieces chosen so far; every option keeps them. */
  itemIds: string[];
  /** The studio's occasion, if one is chosen. */
  occasionId: string | null;
  slots: SlotInfo[];
  familyHex: Map<string, string | null>;
  onUse: (suggestion: Suggestion) => void;
};

/** "Complete this outfit": the engine fills the slots still empty around the chosen pieces. */
export function CompleteOutfit({
  itemIds,
  occasionId,
  slots,
  familyHex,
  onUse,
}: Props) {
  const { space } = useTheme();
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<Suggestions | null>(null);
  const [error, setError] = useState<string | null>(null);
  const suggest = useSuggest();
  const close = () => setOpen(false);

  async function start() {
    setOpen(true);
    setResults(null);
    setError(null);
    try {
      setResults(
        await suggest.mutateAsync({
          occasion_id: occasionId,
          anchor_item_ids: itemIds,
          count: COUNT,
        }),
      );
    } catch (failure) {
      setError(problemFrom(failure).message);
    }
  }

  return (
    <>
      <Button
        label="Complete this outfit"
        variant="secondary"
        // One at a time: an answer still on its way was for the pieces before.
        disabled={itemIds.length === 0 || suggest.isPending}
        onPress={() => void start()}
      />
      <Modal
        visible={open}
        animationType="slide"
        presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
        onRequestClose={close}
      >
        <SheetContent
          title="Ways to complete it"
          actions={<Button label="Close" variant="secondary" onPress={close} />}
        >
          <AppText color="ink-soft">
            Each keeps the pieces you chose and fills the rest from your
            wardrobe.
          </AppText>
          {error ? (
            <>
              <Alert tone="error">{error}</Alert>
              <Button
                label="Try again"
                variant="secondary"
                onPress={() => void start()}
              />
            </>
          ) : !results ? (
            <View
              accessible
              accessibilityLabel="Finding outfits"
              accessibilityLiveRegion="polite"
            >
              <Skeleton height={320} rounded="card" />
            </View>
          ) : results.suggestions.length === 0 ? (
            <Alert>
              {results.missing.map(({ text }) => text).join(" ") ||
                "Nothing goes with these pieces yet."}
            </Alert>
          ) : (
            <View style={{ gap: space[5] }}>
              {results.note && <Alert>{results.note}</Alert>}
              {results.suggestions.map((suggestion) => (
                <Option
                  key={suggestion.id}
                  suggestion={suggestion}
                  slots={slots}
                  familyHex={familyHex}
                  onUse={() => {
                    onUse(suggestion);
                    close();
                  }}
                />
              ))}
            </View>
          )}
        </SheetContent>
      </Modal>
    </>
  );
}

function Option({
  suggestion,
  slots,
  familyHex,
  onUse,
}: {
  suggestion: Suggestion;
  slots: SlotInfo[];
  familyHex: Map<string, string | null>;
  onUse: () => void;
}) {
  const { space } = useTheme();
  const pieces = useBoardPieces(suggestion.pieces);
  const name = suggestionName(suggestion);
  return (
    <View style={{ gap: space[2] }}>
      <OutfitBoard pieces={pieces} slots={slots} familyHex={familyHex} settle />
      <SwatchStrip pieces={pieces} familyHex={familyHex} />
      <AppText variant="label">{name}</AppText>
      <ReasonList reasons={suggestion.reasons} />
      <Button
        label="Use this"
        accessibilityLabel={`Use ${name}`}
        onPress={onUse}
      />
    </View>
  );
}
