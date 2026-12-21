import { useRouter } from "expo-router";
import Check from "lucide-react-native/icons/check";
import ThumbsDown from "lucide-react-native/icons/thumbs-down";
import ThumbsUp from "lucide-react-native/icons/thumbs-up";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import { useRef, useState } from "react";
import { View } from "react-native";

import { problemFrom } from "../api/errors";
import {
  Alert,
  AppText,
  Button,
  OutfitBoard,
  type SlotInfo,
  SwatchStrip,
  toast,
} from "../components";
import { todayIso } from "../lib/dates";
import { useTheme } from "../theme";
import { useBoardPieces } from "./board";
import { DislikeSheet } from "./DislikeSheet";
import { useDeletedOutfits } from "./outfits";
import { ReasonList } from "./ReasonList";
import {
  type Feedback,
  type Suggestion,
  suggestionName,
  useRateSuggestion,
  useSaveSuggestion,
  useWearSuggestion,
} from "./suggestions";
import { Swipeable } from "./Swipeable";

type Props = {
  suggestion: Suggestion;
  slots: SlotInfo[];
  familyHex: Map<string, string | null>;
  occasionName?: string;
  /** What a rating, a save, or a wear changed. Only that, so two at once can't undo each other. */
  onChange: (change: Partial<Suggestion>) => void;
};

/**
 * One suggested outfit, as on the website: the board, its colours, why it works, and what to do
 * with it. Like and dislike change how future suggestions rank; save and wear keep it.
 */
export function SuggestionCard({
  suggestion,
  slots,
  familyHex,
  occasionName,
  onChange,
}: Props) {
  const { colors, space } = useTheme();
  const router = useRouter();
  const rate = useRateSuggestion();
  const save = useSaveSuggestion();
  const wear = useWearSuggestion();
  const [disliking, setDisliking] = useState(false);
  const name = suggestionName(suggestion);
  const pieces = useBoardPieces(suggestion.pieces);
  const { rating, saved_outfit_id: savedAs } = suggestion;
  const deleted = useDeletedOutfits();
  const savedId = savedAs && !deleted.includes(savedAs) ? savedAs : null;
  // What was last sent, so Undo can put back a dislike's reason too.
  const given = useRef<Feedback | null>(null);

  async function send(feedback: Feedback | null): Promise<string | null> {
    try {
      const rated = await rate.mutateAsync({ id: suggestion.id, feedback });
      given.current = feedback;
      onChange({ rating: rated.rating, stale: rated.stale });
      return null;
    } catch (error) {
      return problemFrom(error).message;
    }
  }

  async function press(feedback: Feedback | null) {
    const problem = await send(feedback);
    if (problem) toast.error(problem);
  }

  /** A swipe: the same feedback the buttons send, and an Undo in case it was a slip. */
  async function swiped(feedback: Feedback, done: string) {
    // Nothing new to say, and sending it again would drop the reason for a dislike.
    if (feedback.verdict === rating) return;
    const before = given.current;
    const problem = await send(feedback);
    if (problem) {
      toast.error(problem);
      return;
    }
    toast.success(done, {
      action: {
        label: "Undo",
        onClick: () => {
          // Only this swipe: a rating given since then stays.
          if (given.current === feedback) void press(before);
        },
      },
    });
  }

  async function saveIt() {
    try {
      const outfit = await save.mutateAsync({ id: suggestion.id, body: {} });
      onChange({ saved_outfit_id: outfit.id });
      toast.success("Outfit saved");
    } catch (error) {
      toast.error(problemFrom(error).message);
    }
  }

  async function wearIt() {
    try {
      const log = await wear.mutateAsync({
        id: suggestion.id,
        wornOn: todayIso(),
      });
      onChange({ worn_on: log.worn_on });
      toast.success("Marked as worn today");
    } catch (error) {
      toast.error(problemFrom(error).message);
    }
  }

  const board = (
    <OutfitBoard pieces={pieces} slots={slots} familyHex={familyHex} settle />
  );
  const tick = <Check size={20} color={colors.ink} />;

  return (
    <View style={{ gap: space[2] }}>
      {suggestion.stale ? (
        board
      ) : (
        <Swipeable
          testID={`swipe-${suggestion.id}`}
          enabled={!rate.isPending}
          onLike={() => void swiped({ verdict: "like" }, "Liked")}
          // Exactly what Dislike sends when no reason is given.
          onDislike={() =>
            void swiped(
              { verdict: "dislike", reason: null, item_id: null },
              "Disliked",
            )
          }
        >
          {board}
        </Swipeable>
      )}
      <SwatchStrip pieces={pieces} familyHex={familyHex} />
      <View>
        <AppText variant="title" accessibilityRole="header">
          {name}
        </AppText>
        {occasionName && (
          <AppText variant="small" color="ink-soft">
            {`For ${occasionName.toLowerCase()}`}
          </AppText>
        )}
      </View>
      {suggestion.compromise && (
        <View style={{ flexDirection: "row", gap: space[1] }}>
          <TriangleAlert
            size={16}
            color={colors.consider}
            style={{ marginTop: 2 }}
          />
          <AppText variant="small" color="consider" style={{ flex: 1 }}>
            The closest fit, a step off what the occasion usually calls for.
          </AppText>
        </View>
      )}
      <ReasonList reasons={suggestion.reasons} />
      {suggestion.stale ? (
        <Alert>
          A piece of this outfit has been deleted or archived since it was
          suggested.
        </Alert>
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[1] }}>
          {savedId ? (
            <Button
              label="Saved: view outfit"
              variant="secondary"
              icon={tick}
              onPress={() =>
                router.push({
                  pathname: "/outfit/[id]",
                  params: { id: savedId },
                })
              }
            />
          ) : (
            <Button
              label="Save outfit"
              loading={save.isPending}
              onPress={() => void saveIt()}
            />
          )}
          <Button
            label={suggestion.worn_on ? "Worn today" : "I wore this today"}
            variant="secondary"
            icon={suggestion.worn_on ? tick : undefined}
            disabled={Boolean(suggestion.worn_on)}
            loading={wear.isPending}
            onPress={() => void wearIt()}
          />
          <Button
            label={rating === "like" ? "Liked" : "Like"}
            accessibilityLabel={
              rating === "like" ? `Liked ${name}` : `Like ${name}`
            }
            variant="quiet"
            icon={
              <ThumbsUp
                size={20}
                color={colors.ink}
                fill={rating === "like" ? colors.ink : "none"}
              />
            }
            disabled={rate.isPending}
            onPress={() =>
              void press(rating === "like" ? null : { verdict: "like" })
            }
          />
          <Button
            label={rating === "dislike" ? "Disliked" : "Dislike"}
            accessibilityLabel={
              rating === "dislike" ? `Disliked ${name}` : `Dislike ${name}`
            }
            variant="quiet"
            icon={
              <ThumbsDown
                size={20}
                color={colors.ink}
                fill={rating === "dislike" ? colors.ink : "none"}
              />
            }
            disabled={rate.isPending}
            onPress={() =>
              rating === "dislike" ? void press(null) : setDisliking(true)
            }
          />
        </View>
      )}
      {disliking && (
        <DislikeSheet
          suggestion={suggestion}
          onClose={() => setDisliking(false)}
          onSend={send}
        />
      )}
    </View>
  );
}
