import CircleCheck from "lucide-react-native/icons/circle-check";
import Plus from "lucide-react-native/icons/plus";
import { type ReactNode, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Switch,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { type ApiProblem, problemFrom } from "../api/errors";
import {
  Alert,
  AppText,
  Button,
  Fieldset,
  OutfitBoard,
  Select,
  SwatchStrip,
  TextField,
} from "../components";
import { type Box, inside, screenBox, type ViewHandle } from "../lib/measure";
import type { Reference } from "../profile/profile";
import { useTheme } from "../theme";
import { boardReference, useBoardPieces } from "./board";
import { CompleteOutfit } from "./CompleteOutfit";
import { type ChosenItem, ItemThumb } from "./ItemThumb";
import { type NewOutfit, type Outfit, useOutfitCheck } from "./outfits";
import { type Drag, PieceTray } from "./PieceTray";
import { ScoreMeter } from "./ScoreMeter";
import { ItemPicker } from "./ItemPicker";

type Props = {
  reference: Reference;
  /** The way back and the screen's title, scrolled with the rest. */
  header: ReactNode;
  /** The outfit being edited; left out for a new one. */
  outfit?: Outfit;
  saving: boolean;
  /** With a suggestion id when the pieces are exactly a suggestion the person used. */
  onSave: (body: NewOutfit, suggestionId?: string) => Promise<void>;
};

type Chosen = Record<string, ChosenItem>;

const keyOf = (ids: string[]) => [...ids].sort().join();
const CARRIED = 80;

/**
 * Build an outfit slot by slot, as on the website. The board shows it as it will look; the line
 * under it says what's still needed, checked by the API against the outfit templates. The row of
 * pieces is above the board, so a piece held and dragged always has the board in reach.
 */
export function OutfitStudio({
  reference,
  header,
  outfit,
  saving,
  onSave,
}: Props) {
  const { colors, radius, space } = useTheme();
  const insets = useSafeAreaInsets();
  const [chosen, setChosen] = useState<Chosen>(() =>
    Object.fromEntries(
      (outfit?.pieces ?? []).flatMap(({ slot, item }) =>
        item ? [[slot, item]] : [],
      ),
    ),
  );
  const [name, setName] = useState(outfit?.name ?? "");
  const [occasion, setOccasion] = useState(outfit?.occasion_id ?? "");
  const [favorite, setFavorite] = useState(outfit?.is_favorite ?? false);
  const [picking, setPicking] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [problem, setProblem] = useState<ApiProblem | null>(null);
  // The suggestion last used to complete the outfit, while its pieces and occasion are unchanged:
  // its score and reasons were made for that occasion.
  const [used, setUsed] = useState<{
    id: string;
    key: string;
    occasion: string;
  } | null>(null);

  const ids = Object.values(chosen).map((item) => item.id);
  const check = useOutfitCheck(ids, occasion || null);
  const { slots, familyHex } = boardReference(reference);
  const statusNames = new Map(reference.statuses.map((s) => [s.id, s.name]));
  const core = reference.slots.filter((slot) => slot.role === "core");
  const allowed = new Set(check.data?.optional_slots ?? []);
  const touches = reference.slots.filter(
    (slot) => slot.role !== "core" && (allowed.has(slot.id) || chosen[slot.id]),
  );
  const removed = (outfit?.pieces ?? []).filter(
    (piece) => piece.removed && !chosen[piece.slot],
  );
  const pieces = useBoardPieces([
    ...Object.values(chosen).map((item) => ({ slot: item.slot, item })),
    ...removed.map(({ slot, name: was }) => ({
      slot,
      name: was,
      removed: true,
      item: null,
    })),
  ]);

  const add = (item: ChosenItem) =>
    setChosen((current) => ({ ...current, [item.slot]: item }));
  const takeOut = (slot: string) =>
    setChosen((current) => {
      const next = { ...current };
      delete next[slot];
      return next;
    });

  const page = useRef<ViewHandle>(null);
  const board = useRef<ViewHandle>(null);
  const boxes = useRef<{ page: Box | null; board: Box | null }>({
    page: null,
    board: null,
  });
  const [carried, setCarried] = useState<ChosenItem | null>(null);
  const [over, setOver] = useState(false);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const drag: Drag = {
    onStart: (item, atX, atY) => {
      x.set(atX);
      y.set(atY);
      boxes.current = { page: null, board: null };
      void Promise.all([screenBox(page), screenBox(board)]).then(
        ([pageBox, boardBox]) => {
          boxes.current = { page: pageBox, board: boardBox };
        },
      );
      setCarried(item);
    },
    onMove: (atX, atY) => {
      x.set(atX - (boxes.current.page?.x ?? 0));
      y.set(atY - (boxes.current.page?.y ?? 0));
      setOver(inside(boxes.current.board, atX, atY));
    },
    onDrop: (item, atX, atY) => {
      if (inside(boxes.current.board, atX, atY)) add(item);
    },
    onEnd: () => {
      setCarried(null);
      setOver(false);
    },
  };
  const follow = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.get() - CARRIED / 2 },
      // A little above the finger, so it can be seen.
      { translateY: y.get() - CARRIED },
    ],
  }));

  async function save() {
    setProblem(null);
    try {
      await onSave(
        {
          item_ids: ids,
          name: name.trim() || null,
          occasion_id: occasion || null,
          is_favorite: favorite,
        },
        used?.key === keyOf(ids) && used.occasion === occasion
          ? used.id
          : undefined,
      );
    } catch (error) {
      setProblem(problemFrom(error));
    }
  }

  const status =
    ids.length === 0
      ? "Start with a top or a one-piece."
      : check.isError
        ? `Couldn't check this outfit. ${problemFrom(check.error).message}`
        : check.data?.complete
          ? // The last answer stays while the next loads, but it can't vouch for these pieces.
            check.isPlaceholderData
            ? "Checking this outfit…"
            : `Ready to save: ${check.data.template_name?.toLowerCase() ?? "outfit"}.`
          : check.data?.message;
  const complete = ids.length > 0 && !check.isError && check.data?.complete;

  const row = (slot: { id: string; name: string }) => (
    <SlotRow
      key={slot.id}
      slotName={slot.name}
      item={chosen[slot.id]}
      removedName={removed.find((piece) => piece.slot === slot.id)?.name}
      familyHex={familyHex}
      onChoose={() => setPicking(slot)}
      onRemove={() => takeOut(slot.id)}
    />
  );

  return (
    // The scroll area starts below the status bar, so nothing passes behind the clock.
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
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
          {header}
          <PieceTray
            slots={core}
            chosenIds={ids}
            familyHex={familyHex}
            onAdd={add}
            drag={drag}
            chosenLabel="In the outfit"
            hint="Press a piece to add it, or hold it and drag it onto the board."
          />
          <View style={{ gap: space[2] }}>
            <View
              ref={board}
              testID="board-drop"
              collapsable={false}
              style={{
                borderRadius: radius.card,
                borderWidth: 2,
                borderStyle: "dashed",
                borderColor: over ? colors.denim : "transparent",
              }}
            >
              {pieces.length > 0 ? (
                <OutfitBoard
                  pieces={pieces}
                  slots={slots}
                  familyHex={familyHex}
                />
              ) : (
                <View
                  style={{
                    minHeight: 160,
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: radius.card,
                    backgroundColor: colors.tile,
                  }}
                >
                  <AppText color="ink-soft">
                    Your outfit takes shape here.
                  </AppText>
                </View>
              )}
            </View>
            <SwatchStrip pieces={pieces} familyHex={familyHex} />
            {status && (
              <View style={{ flexDirection: "row", gap: space[1] }}>
                {complete && !check.isPlaceholderData && (
                  <CircleCheck
                    size={20}
                    color={colors.buy}
                    style={{ marginTop: 2 }}
                  />
                )}
                <AppText
                  color="ink-soft"
                  accessibilityLiveRegion="polite"
                  style={{ flex: 1 }}
                >
                  {status}
                </AppText>
              </View>
            )}
            {ids.length > 0 && check.isError && (
              <View style={{ alignSelf: "flex-start" }}>
                <Button
                  label="Check again"
                  variant="secondary"
                  loading={check.isFetching}
                  onPress={() => void check.refetch()}
                />
              </View>
            )}
            {complete && check.data?.score != null && (
              <ScoreMeter
                score={check.data.score}
                good={Boolean(check.data.good)}
                reasons={check.data.reasons ?? []}
              />
            )}
            <CompleteOutfit
              itemIds={ids}
              occasionId={occasion || null}
              slots={slots}
              familyHex={familyHex}
              onUse={(suggestion) => {
                setChosen(
                  Object.fromEntries(
                    suggestion.pieces.map(({ slot, item }) => [slot, item]),
                  ),
                );
                setUsed({
                  id: suggestion.id,
                  occasion,
                  key: keyOf(suggestion.pieces.map(({ item }) => item.id)),
                });
              }}
            />
          </View>

          <Fieldset
            legend="Pieces"
            hint="A top, a bottom, and footwear; or a one-piece and footwear. A layer is optional."
          >
            <View style={{ gap: space[1] }}>{core.map(row)}</View>
          </Fieldset>

          <Fieldset
            legend="Finishing touches"
            hint="A belt, a watch, a bag, a fragrance: add any that finish the look."
          >
            <View style={{ gap: space[1] }}>
              {touches.filter((slot) => chosen[slot.id]).map(row)}
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  gap: space[1],
                }}
              >
                {touches
                  .filter((slot) => !chosen[slot.id])
                  .map((slot) => (
                    <Button
                      key={slot.id}
                      label={slot.name}
                      accessibilityLabel={`Add ${slot.name.toLowerCase()}`}
                      variant="secondary"
                      icon={<Plus size={16} color={colors.ink} />}
                      onPress={() => setPicking(slot)}
                    />
                  ))}
              </View>
            </View>
          </Fieldset>

          <Fieldset legend="Details">
            <View style={{ gap: space[3] }}>
              <TextField
                testID="outfit-name"
                label="Name (optional)"
                hint="Left empty, it's named after its first two pieces."
                value={name}
                onChangeText={setName}
                maxLength={100}
                returnKeyType="done"
                error={problem?.fields.name}
              />
              <Select
                label="Occasion (optional)"
                options={[
                  { value: "", label: "None" },
                  ...reference.occasions.map((o) => ({
                    value: o.id,
                    label: o.name,
                  })),
                ]}
                value={occasion}
                onChange={setOccasion}
                error={problem?.fields.occasion_id}
              />
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: space[3],
                  minHeight: 44,
                }}
              >
                <Switch
                  value={favorite}
                  onValueChange={setFavorite}
                  accessibilityLabel="Favourite"
                  trackColor={{ true: colors.denim, false: colors.line }}
                />
                <AppText>Favourite</AppText>
              </View>
            </View>
          </Fieldset>

          {problem && <Alert tone="error">{problem.message}</Alert>}
          <Button
            label={outfit ? "Save changes" : "Save outfit"}
            loading={saving}
            onPress={() => void save()}
          />
        </ScrollView>
      </KeyboardAvoidingView>

      {/* The piece under the finger. It covers the whole screen, so its place is the screen's. */}
      <View
        ref={page}
        collapsable={false}
        pointerEvents="none"
        style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
      >
        {carried && (
          <Animated.View
            testID="carried-piece"
            style={[{ width: CARRIED, opacity: 0.9 }, follow]}
          >
            <ItemThumb item={carried} familyHex={familyHex} size={CARRIED} />
          </Animated.View>
        )}
      </View>

      {picking && (
        <ItemPicker
          title={picking.name}
          intro="Choose from your wardrobe. Items in the laundry or lent out are marked."
          slotId={picking.id}
          describe={(item) =>
            item.status === "available"
              ? undefined
              : (statusNames.get(item.status) ?? item.status)
          }
          familyHex={familyHex}
          onClose={() => setPicking(null)}
          onChoose={(item) => {
            add(item);
            setPicking(null);
          }}
        />
      )}
    </View>
  );
}

function SlotRow({
  slotName,
  item,
  removedName,
  familyHex,
  onChoose,
  onRemove,
}: {
  slotName: string;
  item: ChosenItem | undefined;
  removedName?: string;
  familyHex: Map<string, string | null>;
  onChoose: () => void;
  onRemove: () => void;
}) {
  const { colors, radius, space } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: space[2],
        padding: space[1],
        borderRadius: radius.control,
        backgroundColor: colors.surface,
      }}
    >
      <ItemThumb item={item ?? null} familyHex={familyHex} size={56} />
      <View style={{ flex: 1 }}>
        <AppText variant="small" color="ink-soft">
          {slotName}
        </AppText>
        <AppText variant="label" numberOfLines={2}>
          {item
            ? item.display_name
            : removedName
              ? `${removedName} was deleted`
              : "Nothing chosen"}
        </AppText>
      </View>
      <View style={{ gap: space[0] }}>
        <Button
          label={item ? "Change" : "Choose"}
          accessibilityLabel={`${item ? "Change" : "Choose"} ${slotName.toLowerCase()}`}
          variant="secondary"
          onPress={onChoose}
        />
        {item && (
          <Button
            label="Remove"
            accessibilityLabel={`Take ${item.display_name} out`}
            variant="quiet"
            onPress={onRemove}
          />
        )}
      </View>
    </View>
  );
}
