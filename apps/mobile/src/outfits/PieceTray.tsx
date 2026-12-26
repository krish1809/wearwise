import { useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { type ReactNode, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";

import { AppText, Button, Fieldset, FilterChip, Skeleton } from "../components";
import { askForMore } from "../lib/askForMore";
import { useTheme } from "../theme";
import { itemsQueryKey, NO_FILTERS, useItems } from "../wardrobe/wardrobe";
import { type ChosenItem, ItemThumb } from "./ItemThumb";

/** A piece carried by a finger; positions are the screen's. */
export type Drag = {
  onStart: (item: ChosenItem, x: number, y: number) => void;
  onMove: (x: number, y: number) => void;
  onDrop: (item: ChosenItem, x: number, y: number) => void;
  /** The finger let go, or the phone took the touch away. */
  onEnd: () => void;
};

// Long enough that swiping the row or the page never picks a piece up.
const HOLD_MS = 250;
// How far a finger shakes while it only means to press.
const STILL = 10;

type Props = {
  slots: { id: string; name: string }[];
  chosenIds: string[];
  familyHex: Map<string, string | null>;
  onAdd: (item: ChosenItem) => void;
  /** Given, pressing a chosen piece takes it out again. */
  onRemove?: (item: ChosenItem) => void;
  /** Given, holding a piece picks it up; pressing it still adds it. */
  drag?: Drag;
  chosenLabel: string;
  hint: string;
};

/** The person's pieces, one slot at a time, in a row to press or drag from. */
export function PieceTray({
  slots,
  chosenIds,
  familyHex,
  onAdd,
  onRemove,
  drag,
  chosenLabel,
  hint,
}: Props) {
  const { space } = useTheme();
  const [slot, setSlot] = useState(slots[0]?.id ?? "top");
  const filters = { ...NO_FILTERS, slot: [slot] };
  const queryClient = useQueryClient();
  const items = useItems(filters);
  const list = items.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <Fieldset legend="Your pieces" hint={hint}>
      <View style={{ gap: space[2] }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[1] }}>
          {slots.map((option) => (
            <FilterChip
              key={option.id}
              label={option.name}
              selected={slot === option.id}
              onPress={() => setSlot(option.id)}
            />
          ))}
        </View>
        {items.isError && !items.data ? (
          <View style={{ gap: space[1], alignItems: "flex-start" }}>
            <AppText color="ink-soft">Couldn&apos;t load your pieces.</AppText>
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => void items.refetch()}
            />
          </View>
        ) : !items.data ? (
          <View accessible accessibilityLabel="Loading your pieces">
            <Skeleton height={124} />
          </View>
        ) : list.length === 0 ? (
          <AppText variant="small" color="ink-soft">
            Nothing of this kind in your wardrobe yet.
          </AppText>
        ) : (
          <FlatList
            // A new slot starts at the beginning of its row.
            key={slot}
            testID="piece-tray"
            horizontal
            showsHorizontalScrollIndicator={false}
            data={list}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ gap: space[1] }}
            ListFooterComponent={
              items.isFetchNextPageError ? (
                <View style={{ justifyContent: "center", gap: space[0] }}>
                  <AppText variant="small" color="ink-soft">
                    Couldn&apos;t load more.
                  </AppText>
                  <Button
                    label="Try again"
                    variant="secondary"
                    onPress={() => void items.fetchNextPage()}
                  />
                </View>
              ) : undefined
            }
            onEndReached={() =>
              askForMore(queryClient, [...itemsQueryKey, filters], items)
            }
            renderItem={({ item }) => {
              const chosen = chosenIds.includes(item.id);
              const tile = (
                <Piece
                  item={item}
                  chosen={chosen}
                  label={`${chosen ? chosenLabel : "Add"}: ${item.display_name}`}
                  familyHex={familyHex}
                  onPress={() =>
                    chosen && onRemove ? onRemove(item) : onAdd(item)
                  }
                />
              );
              return drag ? (
                <Draggable item={item} drag={drag} onPress={() => onAdd(item)}>
                  {tile}
                </Draggable>
              ) : (
                tile
              );
            }}
          />
        )}
      </View>
    </Fieldset>
  );
}

function Piece({
  item,
  chosen,
  label,
  familyHex,
  onPress,
}: {
  item: ChosenItem;
  chosen: boolean;
  label: string;
  familyHex: Map<string, string | null>;
  onPress: () => void;
}) {
  const { colors, radius, space } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: chosen }}
      style={({ pressed }) => ({
        width: 96,
        padding: space[0],
        gap: space[0],
        alignItems: "center",
        borderRadius: radius.card,
        borderWidth: 2,
        borderColor: chosen ? colors.denim : "transparent",
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <ItemThumb item={item} familyHex={familyHex} size={80} />
      <AppText
        variant="small"
        numberOfLines={2}
        style={{ textAlign: "center" }}
      >
        {item.display_name}
      </AppText>
    </Pressable>
  );
}

function Draggable({
  item,
  drag,
  onPress,
  children,
}: {
  item: ChosenItem;
  drag: Drag;
  onPress: () => void;
  children: ReactNode;
}) {
  const pan = usePanGesture({
    testID: `drag-${item.id}`,
    runOnJS: true,
    activateAfterLongPress: HOLD_MS,
    onActivate: ({ absoluteX, absoluteY }) => {
      void Haptics.selectionAsync().catch(() => undefined);
      drag.onStart(item, absoluteX, absoluteY);
    },
    onUpdate: ({ absoluteX, absoluteY }) => drag.onMove(absoluteX, absoluteY),
    onDeactivate: ({
      absoluteX,
      absoluteY,
      translationX,
      translationY,
      canceled,
    }) => {
      if (canceled) return;
      // Held a while but not carried anywhere: a slow press.
      if (Math.hypot(translationX, translationY) < STILL) onPress();
      else drag.onDrop(item, absoluteX, absoluteY);
    },
    onFinalize: () => drag.onEnd(),
  });
  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false}>{children}</View>
    </GestureDetector>
  );
}
