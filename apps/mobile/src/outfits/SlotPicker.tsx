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
import { NO_FILTERS, useItems } from "../wardrobe/wardrobe";
import { type ChosenItem, ItemThumb } from "./ItemThumb";

type Props = {
  /** The part of the outfit being filled. */
  slot: { id: string; name: string };
  statusNames: Map<string, string>;
  familyHex: Map<string, string | null>;
  onClose: () => void;
  onChoose: (item: ChosenItem) => void;
};

/** Choose one of the person's items for a slot, with search. Mounted only while it's open. */
export function SlotPicker({
  slot,
  statusNames,
  familyHex,
  onClose,
  onChoose,
}: Props) {
  const { space } = useTheme();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const items = useItems({ ...NO_FILTERS, q, slot: [slot.id] });
  const shown = (items.data?.pages ?? []).flatMap((page) => page.items);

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
        title={slot.name}
        actions={<Button label="Close" variant="secondary" onPress={onClose} />}
      >
        <AppText color="ink-soft">
          Choose from your wardrobe. Items in the laundry or lent out are
          marked.
        </AppText>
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
              : "Nothing in your wardrobe for this slot yet."}
          </AppText>
        ) : (
          <View style={{ gap: space[1] }}>
            {shown.map((item) => (
              <Choice
                key={item.id}
                item={item}
                status={
                  item.status === "available"
                    ? undefined
                    : (statusNames.get(item.status) ?? item.status)
                }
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
  status,
  familyHex,
  onPress,
}: {
  item: ChosenItem;
  status?: string;
  familyHex: Map<string, string | null>;
  onPress: () => void;
}) {
  const { colors, radius, space } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[item.display_name, status]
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
        {status && (
          <AppText variant="small" color="ink-soft">
            {status}
          </AppText>
        )}
      </View>
    </Pressable>
  );
}
