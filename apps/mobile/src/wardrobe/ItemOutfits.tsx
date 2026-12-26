import { useRouter } from "expo-router";
import { Pressable } from "react-native";

import { Alert, AppText, Button, Card } from "../components";
import { useOutfits } from "../outfits/outfits";
import { useTheme } from "../theme";

/** The saved outfits that use an item, as the website's item page. Hidden when there are none. */
export function ItemOutfits({ itemId }: { itemId: string }) {
  const { colors, minTarget, radius } = useTheme();
  const router = useRouter();
  const outfits = useOutfits(false, itemId);
  const found = (outfits.data?.pages ?? []).flatMap((page) => page.outfits);
  // Said out loud: no outfits is a reason to delete an item, a failed load isn't.
  const failed = outfits.isError && !outfits.data;
  if (found.length === 0 && !failed) return null;
  return (
    <Card>
      <AppText variant="title" accessibilityRole="header">
        In your outfits
      </AppText>
      {found.map((outfit) => (
        <Pressable
          key={outfit.id}
          onPress={() =>
            router.push({ pathname: "/outfit/[id]", params: { id: outfit.id } })
          }
          accessibilityRole="link"
          accessibilityLabel={outfit.display_name}
          style={({ pressed }) => ({
            minHeight: minTarget,
            justifyContent: "center",
            borderRadius: radius.control,
            backgroundColor: pressed ? colors.tile : "transparent",
          })}
        >
          <AppText variant="label" numberOfLines={2}>
            {outfit.display_name}
          </AppText>
        </Pressable>
      ))}
      {failed && (
        <>
          <Alert tone="error">
            Couldn&apos;t load the outfits that use this item.
          </Alert>
          <Button
            label="Try again"
            variant="secondary"
            loading={outfits.isFetching}
            onPress={() => void outfits.refetch()}
          />
        </>
      )}
      {outfits.isFetchNextPageError && (
        <Alert tone="error">Couldn&apos;t load more outfits.</Alert>
      )}
      {outfits.hasNextPage && (
        <Button
          label="Show more"
          variant="quiet"
          loading={outfits.isFetchingNextPage}
          onPress={() => void outfits.fetchNextPage()}
        />
      )}
    </Card>
  );
}
