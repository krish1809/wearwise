import { FlashList } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import Layers from "lucide-react-native/icons/layers";
import Plus from "lucide-react-native/icons/plus";
import Star from "lucide-react-native/icons/star";
import { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  AppText,
  Button,
  EmptyState,
  ErrorState,
  FilterChip,
  OutfitBoard,
  type SlotInfo,
  Skeleton,
  SwatchStrip,
} from "../../src/components";
import { boardReference, useBoardPieces } from "../../src/outfits/board";
import { type Outfit, useOutfits, wornLine } from "../../src/outfits/outfits";
import { useReference } from "../../src/profile/profile";
import { Screen, Waiting } from "../../src/startup/StartGate";
import { useTheme } from "../../src/theme";

/** Saved outfits, as on the website: every one or the favourites, and more as you scroll. */
export default function Outfits() {
  const { colors, space } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [favorite, setFavorite] = useState(false);
  const reference = useReference();
  const outfits = useOutfits(favorite);

  if (
    (reference.isError && !reference.data) ||
    (outfits.isError && !outfits.data)
  ) {
    return (
      <Screen>
        <ErrorState
          title="Couldn't load your outfits"
          message="Check your connection and try again."
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => {
                void reference.refetch();
                void outfits.refetch();
              }}
            />
          }
        />
      </Screen>
    );
  }
  if (!reference.data) return <Waiting />;
  const board = boardReference(reference.data);
  const occasions = new Map(
    reference.data.occasions.map((o) => [o.id, o.name]),
  );
  const build = () => router.push("/outfit/new");

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <FlashList
        testID="outfits-list"
        data={(outfits.data?.pages ?? []).flatMap((page) => page.outfits)}
        numColumns={2}
        keyExtractor={(outfit) => outfit.id}
        contentContainerStyle={{
          paddingHorizontal: space[3],
          paddingTop: space[4],
          paddingBottom: space[4],
        }}
        ListHeaderComponent={
          <View style={{ gap: space[3], paddingBottom: space[3] }}>
            <AppText variant="heading" accessibilityRole="header">
              Outfits
            </AppText>
            <Button
              label="New outfit"
              icon={<Plus size={20} color={colors["on-ink"]} />}
              onPress={build}
            />
            <View
              style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}
            >
              <Button
                label="Suggest outfits"
                variant="secondary"
                onPress={() => router.push("/suggest")}
              />
              <Button
                label="Remix"
                variant="secondary"
                onPress={() => router.push("/remix")}
              />
              <Button
                label="Wear log"
                variant="secondary"
                onPress={() => router.push("/worn")}
              />
            </View>
            <FilterChip
              label="Favourites only"
              selected={favorite}
              onPress={() => setFavorite(!favorite)}
            />
          </View>
        }
        ListEmptyComponent={
          !outfits.data ? (
            <View
              accessible
              accessibilityLabel="Loading your outfits"
              style={{ gap: space[3] }}
            >
              <Skeleton height={220} rounded="card" />
              <Skeleton height={220} rounded="card" />
            </View>
          ) : favorite ? (
            <EmptyState
              title="No favourites yet"
              message="Mark an outfit as a favourite from its page, and it shows up here."
            />
          ) : (
            <EmptyState
              icon={<Layers size={32} color={colors["ink-soft"]} />}
              title="No outfits yet"
              message="Put one together from your wardrobe. A top, a bottom, and a pair of shoes are enough."
              action={<Button label="Build an outfit" onPress={build} />}
            />
          )
        }
        ListFooterComponent={
          outfits.isFetchingNextPage ? (
            <ActivityIndicator
              color={colors.denim}
              accessibilityLabel="Loading more outfits"
              style={{ marginVertical: space[3] }}
            />
          ) : outfits.isFetchNextPageError ? (
            <View style={{ gap: space[1], alignItems: "center" }}>
              <AppText color="ink-soft">
                Couldn&apos;t load more outfits.
              </AppText>
              <Button
                label="Try again"
                variant="secondary"
                onPress={() => void outfits.fetchNextPage()}
              />
            </View>
          ) : null
        }
        onEndReached={() => {
          // After a failure the list asks again on every render, so the person asks instead.
          if (
            outfits.hasNextPage &&
            !outfits.isFetchingNextPage &&
            !outfits.isFetchNextPageError
          )
            // The list can ask twice before it's drawn again: the second joins the first.
            void outfits.fetchNextPage({ cancelRefetch: false });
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
            <OutfitCard
              outfit={item}
              {...board}
              occasionName={
                item.occasion_id ? occasions.get(item.occasion_id) : undefined
              }
              onPress={() =>
                router.push({
                  pathname: "/outfit/[id]",
                  params: { id: item.id },
                })
              }
            />
          </View>
        )}
      />
    </View>
  );
}

/** A saved outfit in the list: its board, then its name and when it was last worn. */
function OutfitCard({
  outfit,
  slots,
  familyHex,
  occasionName,
  onPress,
}: {
  outfit: Outfit;
  slots: SlotInfo[];
  familyHex: Map<string, string | null>;
  occasionName?: string;
  onPress: () => void;
}) {
  const { colors, space } = useTheme();
  const pieces = useBoardPieces(outfit.pieces);
  const detail = [
    occasionName,
    wornLine(outfit),
    outfit.complete ? null : "A piece was deleted",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[
        outfit.display_name,
        outfit.is_favorite ? "favourite" : null,
        detail,
      ]
        .filter(Boolean)
        .join(", ")}
      style={({ pressed }) => ({ gap: space[1], opacity: pressed ? 0.8 : 1 })}
    >
      <OutfitBoard
        pieces={pieces}
        slots={slots}
        familyHex={familyHex}
        size="small"
      />
      <SwatchStrip pieces={pieces} familyHex={familyHex} />
      <View>
        <View
          style={{ flexDirection: "row", alignItems: "center", gap: space[0] }}
        >
          <AppText
            variant="smallLabel"
            numberOfLines={1}
            style={{ flexShrink: 1 }}
          >
            {outfit.display_name}
          </AppText>
          {outfit.is_favorite && (
            <Star size={16} color={colors.denim} fill={colors.denim} />
          )}
        </View>
        <AppText variant="small" color="ink-soft" numberOfLines={2}>
          {detail}
        </AppText>
      </View>
    </Pressable>
  );
}
