import { FlashList } from "@shopify/flash-list";
import { shadowFloat } from "@wearwise/tokens";
import { useRouter } from "expo-router";
import Plus from "lucide-react-native/icons/plus";
import Search from "lucide-react-native/icons/search";
import Shirt from "lucide-react-native/icons/shirt";
import SlidersHorizontal from "lucide-react-native/icons/sliders-horizontal";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { usePhotoSource } from "../../src/api/photos";
import {
  AppText,
  Button,
  EmptyState,
  ErrorState,
  ItemPhoto,
  type PhotoSource,
  PhotoTile,
  RemovableChip,
  Select,
  SheetContent,
  Skeleton,
} from "../../src/components";
import { type Reference, useReference } from "../../src/profile/profile";
import { Screen, Waiting } from "../../src/startup/StartGate";
import { useTheme } from "../../src/theme";
import { FilterPanel } from "../../src/wardrobe/FilterPanel";
import {
  activeCount,
  type Category,
  cleared,
  itemDetail,
  type ItemSummary,
  LIST_FILTERS,
  NO_FILTERS,
  type Sort,
  SORTS,
  useCategories,
  useItems,
  type WardrobeFilters,
  withToggled,
} from "../../src/wardrobe/wardrobe";

/** The wardrobe, as on the website: search, filters, sort, and more items as you scroll. */
export default function Wardrobe() {
  const reference = useReference();
  const categories = useCategories();

  if (reference.isError || categories.isError) {
    return (
      <Screen>
        <ErrorState
          title="Couldn't load your wardrobe"
          message="Check your connection and try again."
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => {
                void reference.refetch();
                void categories.refetch();
              }}
            />
          }
        />
      </Screen>
    );
  }
  if (!reference.data || !categories.data) return <Waiting />;
  return <Grid reference={reference.data} categories={categories.data} />;
}

function Grid({
  reference,
  categories,
}: {
  reference: Reference;
  categories: Category[];
}) {
  const { colors, fonts, minTarget, radius, scheme, space } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [filters, setFilters] = useState<WardrobeFilters>(NO_FILTERS);
  const [search, setSearch] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const items = useItems(filters);

  // Search as the person types, once they pause.
  useEffect(() => {
    if (search === filters.q) return;
    const timer = setTimeout(
      () => setFilters((current) => ({ ...current, q: search })),
      300,
    );
    return () => clearTimeout(timer);
  }, [search, filters.q]);

  const names = useMemo(() => {
    const byId = new Map<string, string>();
    for (const list of [
      reference.category_groups,
      reference.seasons,
      reference.occasions,
      reference.style_profiles,
      reference.statuses,
    ]) {
      for (const entry of list) byId.set(entry.id, entry.name);
    }
    return byId;
  }, [reference]);
  const colourNames = useMemo(
    () => new Map(reference.color_families.map((c) => [c.id, c.name])),
    [reference],
  );
  const colourHex = useMemo(
    () => new Map(reference.color_families.map((c) => [c.id, c.hex])),
    [reference],
  );
  const categoryNames = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories],
  );

  const pages = items.data?.pages ?? [];
  const shown = pages.flatMap((page) => page.items);
  const total = pages[0]?.total ?? 0;
  const filtering = activeCount(filters) > 0 || filters.q.trim() !== "";
  const active = LIST_FILTERS.flatMap((name) =>
    filters[name].map((value) => ({
      name,
      value,
      label:
        (name === "color" ? colourNames.get(value) : names.get(value)) ?? value,
    })),
  );
  const clearAll = () => {
    setSearch("");
    setFilters({ ...cleared(filters), q: "" });
  };

  const header = (
    <View style={{ gap: space[3], paddingBottom: space[3] }}>
      <View>
        <AppText variant="heading" accessibilityRole="header">
          {filters.archived ? "Archived items" : "Wardrobe"}
        </AppText>
        {items.data && (
          <AppText color="ink-soft" accessibilityLiveRegion="polite">
            {total} {total === 1 ? "item" : "items"}
            {filtering ? " match" : ""}
          </AppText>
        )}
      </View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: space[1],
          minHeight: minTarget,
          paddingHorizontal: space[2],
          borderRadius: radius.control,
          borderWidth: 1,
          borderColor: colors["line-strong"],
          backgroundColor: colors.surface,
        }}
      >
        <Search size={20} color={colors["ink-soft"]} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search name, brand, colour, or type"
          placeholderTextColor={colors["ink-soft"]}
          accessibilityLabel="Search your wardrobe"
          returnKeyType="search"
          autoCorrect={false}
          style={{
            flex: 1,
            minHeight: minTarget,
            color: colors.ink,
            fontFamily: fonts.text,
            fontSize: 16,
          }}
        />
      </View>
      <View style={{ flexDirection: "row", gap: space[2] }}>
        <View style={{ flex: 1 }}>
          <Button
            label={
              activeCount(filters) > 0
                ? `Filters (${activeCount(filters)})`
                : "Filters"
            }
            variant="secondary"
            icon={<SlidersHorizontal size={18} color={colors.ink} />}
            onPress={() => setSheetOpen(true)}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Select
            label="Sort"
            value={filters.sort}
            onChange={(sort) => setFilters({ ...filters, sort: sort as Sort })}
            options={[...SORTS]}
          />
        </View>
      </View>
      {active.length > 0 && (
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            gap: space[1],
          }}
        >
          {active.map(({ name, value, label }) => (
            <RemovableChip
              key={`${name}-${value}`}
              label={label}
              onRemove={() => setFilters(withToggled(filters, name, value))}
            />
          ))}
          <Button
            label="Clear all"
            variant="quiet"
            onPress={() => setFilters(cleared(filters))}
          />
        </View>
      )}
    </View>
  );

  const empty = items.isError ? (
    <ErrorState
      title="Couldn't load your items"
      message="Check your connection and try again."
      action={
        <Button
          label="Try again"
          variant="secondary"
          onPress={() => void items.refetch()}
        />
      }
    />
  ) : !items.data ? (
    <View
      accessibilityLabel="Loading your items"
      style={{ flexDirection: "row", flexWrap: "wrap", gap: space[3] }}
    >
      {Array.from({ length: 4 }, (_, index) => (
        <View key={index} style={{ width: "47%" }}>
          <Skeleton height={200} rounded="card" />
        </View>
      ))}
    </View>
  ) : filtering || filters.archived ? (
    <EmptyState
      title={filters.archived ? "Nothing archived" : "Nothing matches"}
      message={
        filters.archived
          ? "Items you archive are kept here, out of your wardrobe and suggestions."
          : "No item fits every filter. Remove one to see more."
      }
      action={
        filtering ? (
          <Button
            label="Clear search and filters"
            variant="secondary"
            onPress={clearAll}
          />
        ) : undefined
      }
    />
  ) : (
    <EmptyState
      icon={<Shirt size={32} color={colors["ink-soft"]} />}
      title="Your wardrobe is empty"
      message="Add your first item. A photo and a colour are enough."
      action={
        <Button
          label="Add your first item"
          onPress={() => router.push("/item/new")}
        />
      }
    />
  );

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <FlashList
        testID="wardrobe-list"
        data={shown}
        numColumns={2}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          paddingHorizontal: space[3],
          paddingTop: space[4],
          // Room for the add button, so it never covers the last tiles.
          paddingBottom: 56 + space[3] * 2,
        }}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={
          items.isFetchingNextPage ? (
            <ActivityIndicator
              color={colors.denim}
              accessibilityLabel="Loading more items"
              style={{ marginVertical: space[3] }}
            />
          ) : items.isFetchNextPageError ? (
            <View style={{ gap: space[1], alignItems: "center" }}>
              <AppText color="ink-soft">Couldn&apos;t load more items.</AppText>
              <Button
                label="Try again"
                variant="secondary"
                onPress={() => void items.fetchNextPage()}
              />
            </View>
          ) : null
        }
        onEndReached={() => {
          // After a failure the list asks again on every render, so the person asks instead.
          if (
            items.hasNextPage &&
            !items.isFetchingNextPage &&
            !items.isFetchNextPageError
          )
            // The list can ask twice before it's drawn again: the second joins the first.
            void items.fetchNextPage({ cancelRefetch: false });
        }}
        onEndReachedThreshold={0.5}
        renderItem={({ item, index }) => (
          <View
            style={{
              flex: 1,
              paddingBottom: space[4],
              // A gutter between the two columns.
              paddingLeft: index % 2 === 1 ? space[1] : 0,
              paddingRight: index % 2 === 0 ? space[1] : 0,
            }}
          >
            <Tile
              item={item}
              detail={itemDetail(item, colourNames, categoryNames)}
              statusName={names.get(item.status) ?? item.status}
              hex={item.color_hex ?? colourHex.get(item.color_primary) ?? null}
              onPress={() =>
                router.push({ pathname: "/item/[id]", params: { id: item.id } })
              }
            />
          </View>
        )}
      />
      <Modal
        visible={sheetOpen}
        animationType="slide"
        presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
        onRequestClose={() => setSheetOpen(false)}
      >
        <SheetContent
          title="Filters"
          actions={
            <Button
              label={`Show ${total} ${total === 1 ? "item" : "items"}`}
              onPress={() => setSheetOpen(false)}
            />
          }
        >
          <FilterPanel
            filters={filters}
            reference={reference}
            onChange={setFilters}
          />
        </SheetContent>
      </Modal>
      {/* Above the tab bar, as the design system places it. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add item"
        onPress={() => router.push("/item/new")}
        style={({ pressed }) => ({
          position: "absolute",
          right: space[3],
          bottom: space[3],
          width: 56,
          height: 56,
          borderRadius: 28,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.denim,
          opacity: pressed ? 0.85 : 1,
          boxShadow: shadowFloat[scheme],
        })}
      >
        <Plus size={24} color={colors["on-ink"]} />
      </Pressable>
    </View>
  );
}

function Tile({
  item,
  detail,
  statusName,
  hex,
  onPress,
}: {
  item: ItemSummary;
  detail: string;
  statusName: string;
  hex: string | null;
  onPress: () => void;
}) {
  return (
    <PhotoTile
      name={item.display_name}
      detail={
        item.status === "available" ? detail : `${statusName} · ${detail}`
      }
      onPress={onPress}
    >
      {item.photo ? (
        <TilePhoto
          photoId={item.photo.id}
          alt={`${item.display_name}, ${detail}`}
          hex={hex}
        />
      ) : (
        <ItemPhoto
          photo={null}
          alt={`${item.display_name}, ${detail}`}
          hex={hex}
        />
      )}
    </PhotoTile>
  );
}

/** A tile's photo, asked for with the current sign-in. */
function TilePhoto({
  photoId,
  alt,
  hex,
}: {
  photoId: string;
  alt: string;
  hex: string | null;
}) {
  const source = usePhotoSource(photoId, "thumb");
  return <ItemPhoto photo={source as PhotoSource} alt={alt} hex={hex} />;
}
