import { useEffect, useState } from "react";
import { Modal, Platform, Pressable, View } from "react-native";

import {
  Alert,
  AppText,
  Button,
  SheetContent,
  Skeleton,
  TextField,
} from "../components";
import { useTheme } from "../theme";
import { type ItemSummary, NO_FILTERS, useItems } from "../wardrobe/wardrobe";
import { ItemThumb } from "./ItemThumb";

type Props = {
  title: string;
  intro: string;
  /** Only the items for this part of an outfit. */
  slotId?: string;
  /** Items that can't be chosen. */
  exclude?: string[];
  /** The line under an item's name. */
  describe: (item: ItemSummary) => string | undefined;
  /** What went wrong with the last choice. A message at the top would be behind the sheet. */
  problem?: string | null;
  busy?: boolean;
  familyHex: Map<string, string | null>;
  onClose: () => void;
  onChoose: (item: ItemSummary) => void;
};

/** Choose one of the person's items, with search. Mounted only while it's open. */
export function ItemPicker({
  title,
  intro,
  slotId,
  exclude = [],
  describe,
  problem,
  busy = false,
  familyHex,
  onClose,
  onChoose,
}: Props) {
  const { space } = useTheme();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const items = useItems({
    ...NO_FILTERS,
    q,
    ...(slotId && { slot: [slotId] }),
  });
  const shown = (items.data?.pages ?? [])
    .flatMap((page) => page.items)
    .filter((item) => !exclude.includes(item.id));

  // Search as the person types, once they pause.
  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      onRequestClose={onClose}
    >
      <SheetContent
        title={title}
        actions={<Button label="Close" variant="secondary" onPress={onClose} />}
      >
        <AppText color="ink-soft">{intro}</AppText>
        {problem && <Alert tone="error">{problem}</Alert>}
        <TextField
          label="Search these items"
          value={search}
          onChangeText={setSearch}
          autoCorrect={false}
          returnKeyType="search"
        />
        {items.isError && !items.data ? (
          <>
            <Alert tone="error">Couldn&apos;t load your items.</Alert>
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => void items.refetch()}
            />
          </>
        ) : !items.data ? (
          <View accessible accessibilityLabel="Loading your items">
            <Skeleton height={160} />
          </View>
        ) : shown.length === 0 ? (
          <AppText color="ink-soft">
            {q
              ? "Nothing matches. Try another word."
              : slotId
                ? "Nothing in your wardrobe for this slot yet."
                : "No other items in your wardrobe yet."}
          </AppText>
        ) : (
          <View style={{ gap: space[1] }}>
            {shown.map((item) => (
              <Choice
                key={item.id}
                item={item}
                detail={describe(item)}
                disabled={busy}
                familyHex={familyHex}
                onPress={() => onChoose(item)}
              />
            ))}
          </View>
        )}
        {items.isFetchNextPageError && (
          <Alert tone="error">Couldn&apos;t load more items.</Alert>
        )}
        {items.hasNextPage && (
          <Button
            label="Show more"
            variant="quiet"
            loading={items.isFetchingNextPage}
            onPress={() => void items.fetchNextPage()}
          />
        )}
      </SheetContent>
    </Modal>
  );
}

function Choice({
  item,
  detail,
  disabled,
  familyHex,
  onPress,
}: {
  item: ItemSummary;
  detail?: string;
  disabled: boolean;
  familyHex: Map<string, string | null>;
  onPress: () => void;
}) {
  const { colors, radius, space } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      accessibilityLabel={[item.display_name, detail]
        .filter(Boolean)
        .join(", ")}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: space[2],
        padding: space[0],
        borderRadius: radius.control,
        backgroundColor: pressed ? colors.tile : "transparent",
      })}
    >
      <ItemThumb item={item} familyHex={familyHex} size={64} />
      <View style={{ flex: 1 }}>
        <AppText variant="label" numberOfLines={2}>
          {item.display_name}
        </AppText>
        {detail && (
          <AppText variant="small" color="ink-soft">
            {detail}
          </AppText>
        )}
      </View>
    </Pressable>
  );
}
