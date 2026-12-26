import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import Copy from "lucide-react-native/icons/copy";
import Pencil from "lucide-react-native/icons/pencil";
import Star from "lucide-react-native/icons/star";
import { Alert as Confirm, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiRequestError, problemFrom } from "../../src/api/errors";
import {
  Alert,
  AppText,
  BackLink,
  Button,
  EmptyState,
  ErrorState,
  OutfitBoard,
  SwatchStrip,
  toast,
} from "../../src/components";
import { todayIso } from "../../src/lib/dates";
import { boardReference, useBoardPieces } from "../../src/outfits/board";
import { MarkWorn } from "../../src/outfits/MarkWorn";
import {
  type Outfit,
  useDeleteOutfit,
  useDuplicateOutfit,
  useOutfit,
  useUpdateOutfit,
  wornLine,
} from "../../src/outfits/outfits";
import { ReasonList } from "../../src/outfits/ReasonList";
import { type Reference, useReference } from "../../src/profile/profile";
import { Screen, Waiting } from "../../src/startup/StartGate";
import { useTheme } from "../../src/theme";
import { WearLogList } from "../../src/worn/WearLogList";

/** One saved outfit, as the website's outfit page: why it works, favourite, worn, copy, delete. */
export default function OutfitPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const outfit = useOutfit(id);
  const reference = useReference();
  const back = () =>
    router.canGoBack() ? router.back() : router.replace("/outfits");

  if (
    outfit.error instanceof ApiRequestError &&
    outfit.error.problem.code === "outfit_not_found"
  ) {
    return (
      <Screen>
        <EmptyState
          title="That outfit doesn't exist"
          message="It may have been deleted."
          action={<Button label="Go back" variant="secondary" onPress={back} />}
        />
      </Screen>
    );
  }
  if (
    (outfit.isError && !outfit.data) ||
    (reference.isError && !reference.data)
  ) {
    return (
      <Screen>
        <ErrorState
          title="Couldn't load this outfit"
          message="Check your connection and try again."
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => {
                void outfit.refetch();
                void reference.refetch();
              }}
            />
          }
        />
      </Screen>
    );
  }
  if (!outfit.data || !reference.data) return <Waiting />;
  return (
    <Details outfit={outfit.data} reference={reference.data} onBack={back} />
  );
}

function Details({
  outfit,
  reference,
  onBack,
}: {
  outfit: Outfit;
  reference: Reference;
  onBack: () => void;
}) {
  const { colors, minTarget, space } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const navigation = useNavigation();
  const update = useUpdateOutfit(outfit.id);
  const duplicate = useDuplicateOutfit(outfit.id);
  const remove = useDeleteOutfit(outfit.id);
  const pieces = useBoardPieces(outfit.pieces);
  const board = boardReference(reference);
  const occasion = reference.occasions.find(
    (o) => o.id === outfit.occasion_id,
  )?.name;

  async function toggleFavourite() {
    try {
      await update.mutateAsync({ is_favorite: !outfit.is_favorite });
    } catch (error) {
      toast.error(problemFrom(error).message);
    }
  }

  async function copy() {
    try {
      const made = await duplicate.mutateAsync();
      toast.success("Copy saved");
      // They may have gone elsewhere while it saved.
      if (navigation.isFocused())
        router.push({ pathname: "/outfit/[id]", params: { id: made.id } });
    } catch (error) {
      toast.error(problemFrom(error).message);
    }
  }

  function confirmDelete() {
    // The system's own dialog: screen readers and the back button already work with it.
    Confirm.alert(
      `Delete ${outfit.display_name}?`,
      "The outfit goes, but not its items. The days you wore it stay in your wear log.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete outfit",
          style: "destructive",
          onPress: () =>
            void remove.mutateAsync().then(
              () => {
                toast.success("Outfit deleted");
                if (navigation.isFocused()) onBack();
              },
              (error: unknown) => toast.error(problemFrom(error).message),
            ),
        },
      ],
    );
  }

  return (
    // The scroll area starts below the status bar, so nothing passes behind the clock.
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <ScrollView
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
        <BackLink label="Back" accessibilityLabel="Back" onPress={onBack} />
        <View style={{ flexDirection: "row", gap: space[2] }}>
          <View style={{ flex: 1, gap: space[0] }}>
            <AppText variant="heading" accessibilityRole="header">
              {outfit.display_name}
            </AppText>
            <AppText color="ink-soft">
              {[occasion, wornLine(outfit)].filter(Boolean).join(" · ")}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="togglebutton"
            accessibilityLabel="Favourite"
            accessibilityState={{ checked: outfit.is_favorite }}
            disabled={update.isPending}
            onPress={() => void toggleFavourite()}
            style={{
              width: minTarget,
              height: minTarget,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Star
              size={24}
              color={outfit.is_favorite ? colors.denim : colors["ink-soft"]}
              fill={outfit.is_favorite ? colors.denim : "none"}
            />
          </Pressable>
        </View>
        <View style={{ gap: space[2] }}>
          <OutfitBoard pieces={pieces} {...board} />
          <SwatchStrip pieces={pieces} familyHex={board.familyHex} />
        </View>
        {!outfit.complete && <Alert>A piece of this outfit was deleted.</Alert>}
        {outfit.reasons.length > 0 && (
          <View style={{ gap: space[1] }}>
            <AppText variant="label" accessibilityRole="header">
              Why it works
            </AppText>
            <ReasonList reasons={outfit.reasons} />
          </View>
        )}
        {outfit.pieces.some((piece) => piece.item) && (
          <MarkWorn
            what={{ outfit_id: outfit.id }}
            wornToday={outfit.last_worn_on === todayIso()}
          />
        )}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
          <Button
            label="Edit"
            variant="secondary"
            icon={<Pencil size={20} color={colors.ink} />}
            onPress={() =>
              router.push({
                pathname: "/outfit/edit/[id]",
                params: { id: outfit.id },
              })
            }
          />
          <Button
            label="Duplicate"
            variant="secondary"
            icon={<Copy size={20} color={colors.ink} />}
            loading={duplicate.isPending}
            onPress={() => void copy()}
          />
          <Button
            label="Delete"
            variant="quiet"
            loading={remove.isPending}
            onPress={confirmDelete}
          />
        </View>
        <View style={{ gap: space[2] }}>
          <AppText variant="title" accessibilityRole="header">
            When you wore it
          </AppText>
          <WearLogList
            outfitId={outfit.id}
            reference={reference}
            empty={<AppText color="ink-soft">Not worn yet.</AppText>}
          />
        </View>
      </ScrollView>
    </View>
  );
}
