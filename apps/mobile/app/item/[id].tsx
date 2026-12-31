import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import Pencil from "lucide-react-native/icons/pencil";
import { Alert as Confirm, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ApiRequestError, problemFrom } from "../../src/api/errors";
import { usePhotoSource } from "../../src/api/photos";
import {
  Alert,
  AppText,
  BackLink,
  Button,
  Card,
  EmptyState,
  ErrorState,
  ItemPhoto,
  type PhotoSource,
  Select,
  toast,
} from "../../src/components";
import { dayPhrase, todayIso } from "../../src/lib/dates";
import { formatRupees } from "../../src/lib/money";
import { MarkWorn } from "../../src/outfits/MarkWorn";
import { type Reference, useReference } from "../../src/profile/profile";
import { Screen, Waiting } from "../../src/startup/StartGate";
import { useTheme } from "../../src/theme";
import { ItemOutfits } from "../../src/wardrobe/ItemOutfits";
import { MatchingSet } from "../../src/wardrobe/MatchingSet";
import {
  type Category,
  type Item,
  itemDetail,
  useArchiveItem,
  useCategories,
  useDeleteItem,
  useItem,
  useUpdateItem,
} from "../../src/wardrobe/wardrobe";

/** One item, as the website's item page: photo, facts, status, edit, archive and delete. */
export default function ItemPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const item = useItem(id);
  const reference = useReference();
  const categories = useCategories();
  const back = () =>
    router.canGoBack() ? router.back() : router.replace("/wardrobe");

  if (
    item.error instanceof ApiRequestError &&
    item.error.problem.code === "item_not_found"
  ) {
    return (
      <Screen>
        <EmptyState
          title="That item doesn't exist"
          message="It may have been deleted."
          action={
            <Button
              label="Back to your wardrobe"
              variant="secondary"
              onPress={back}
            />
          }
        />
      </Screen>
    );
  }
  // What's already here stays when only a refresh fails.
  if (
    (item.isError && !item.data) ||
    (reference.isError && !reference.data) ||
    (categories.isError && !categories.data)
  ) {
    return (
      <Screen>
        <ErrorState
          title="Couldn't load this item"
          message="Check your connection and try again."
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => {
                void item.refetch();
                void reference.refetch();
                void categories.refetch();
              }}
            />
          }
        />
      </Screen>
    );
  }
  if (!item.data || !reference.data || !categories.data) return <Waiting />;
  return (
    <Details
      item={item.data}
      reference={reference.data}
      categories={categories.data}
      onBack={back}
    />
  );
}

function Details({
  item,
  reference,
  categories,
  onBack,
}: {
  item: Item;
  reference: Reference;
  categories: Category[];
  onBack: () => void;
}) {
  const { colors, radius, space } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const navigation = useNavigation();
  const update = useUpdateItem(item.id);
  const archive = useArchiveItem(item.id);
  const remove = useDeleteItem(item.id);
  const colourNames = new Map(
    reference.color_families.map((c) => [c.id, c.name]),
  );
  const categoryNames = new Map(categories.map((c) => [c.id, c.name]));
  const name = (list: { id: string; name: string }[], id: string | null) =>
    list.find((entry) => entry.id === id)?.name ?? id;
  const detail = itemDetail(item, colourNames, categoryNames);
  const hex =
    item.color_hex ??
    reference.color_families.find((c) => c.id === item.color_primary)?.hex ??
    null;

  // Outfits are built from clothes, shoes, and accessories; fragrance and grooming ride along.
  const role = reference.slots.find((slot) => slot.id === item.slot)?.role;
  const wearable = role === "core" || role === "accessory";

  const facts: [string, string | null][] = [
    ["Brand", item.brand],
    ["Size", item.size_label],
    [
      "Second colour",
      item.color_secondary
        ? (colourNames.get(item.color_secondary) ?? null)
        : null,
    ],
    ["Pattern", name(reference.patterns, item.pattern)],
    ["Fabric", item.fabric ? name(reference.fabrics, item.fabric) : null],
    ["Fit", item.fit ? name(reference.fits, item.fit) : null],
    ["Formality", name(reference.formality_levels, String(item.formality))],
    [
      "Seasons",
      item.seasons.length
        ? item.seasons.map((s) => name(reference.seasons, s)).join(", ")
        : "Any season",
    ],
    [
      "Occasions",
      item.occasion_ids.map((o) => name(reference.occasions, o)).join(", ") ||
        null,
    ],
    [
      "Style",
      item.style_tags
        .map((t) => name(reference.style_profiles, t))
        .join(", ") || null,
    ],
    ["Price", item.price !== null ? formatRupees(item.price) : null],
    [
      "Bought",
      item.purchased_on
        ? new Date(`${item.purchased_on}T00:00:00`).toLocaleDateString(
            "en-IN",
            { day: "numeric", month: "long", year: "numeric" },
          )
        : null,
    ],
    [
      "Wash after",
      item.wears_before_wash === null
        ? "Not on a schedule"
        : item.wears_before_wash === 1
          ? "Every wear"
          : `${item.wears_before_wash} wears`,
    ],
    ["Notes", item.notes],
  ];

  async function changeStatus(status: string) {
    if (status === item.status) return;
    try {
      await update.mutateAsync({ status });
      toast.success(
        `Marked as ${name(reference.statuses, status)?.toLowerCase()}`,
      );
    } catch (error) {
      toast.error(problemFrom(error).message);
    }
  }

  async function toggleArchive(archived = !item.archived) {
    try {
      await archive.mutateAsync(archived);
      if (archived) {
        // Archiving hides it everywhere, so it can be taken back straight away.
        toast.success("Archived", {
          action: { label: "Undo", onClick: () => void toggleArchive(false) },
        });
      } else {
        toast.success("Back in your wardrobe");
      }
    } catch (error) {
      toast.error(problemFrom(error).message);
    }
  }

  function confirmDelete() {
    // The system's own dialog: screen readers and the back button already work with it.
    Confirm.alert(
      `Delete ${item.display_name}?`,
      "The item and its photo are deleted for good. To keep it but hide it, archive it instead.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete item",
          style: "destructive",
          onPress: () =>
            void remove.mutateAsync().then(
              () => {
                toast.success(`${item.display_name} deleted`);
                // They may have gone elsewhere while it was deleted.
                if (navigation.isFocused()) onBack();
              },
              (error: unknown) => toast.error(problemFrom(error).message),
            ),
        },
      ],
    );
  }

  const wash =
    item.wears_before_wash === null
      ? null
      : item.wears_since_wash >= item.wears_before_wash
        ? "Due a wash."
        : `${item.wears_since_wash} of ${item.wears_before_wash} ${item.wears_before_wash === 1 ? "wear" : "wears"} before a wash.`;

  return (
    // The scroll area starts below the status bar, which would take taps on the way back.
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
        <BackLink
          label="Wardrobe"
          accessibilityLabel="Back to your wardrobe"
          onPress={onBack}
        />
        <View
          style={{
            aspectRatio: 3 / 4,
            maxHeight: 480,
            borderRadius: radius.card,
            backgroundColor: colors.tile,
            padding: space[4],
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {item.photo ? (
            <FullPhoto
              photoId={item.photo.id}
              alt={`${item.display_name}, ${detail}`}
              hex={hex}
            />
          ) : (
            <ItemPhoto
              photo={null}
              kind={item}
              alt={`${item.display_name}, ${detail}`}
              hex={hex}
            />
          )}
        </View>
        <View style={{ gap: space[1] }}>
          <AppText variant="heading" accessibilityRole="header">
            {item.display_name}
          </AppText>
          <AppText color="ink-soft">{detail}</AppText>
        </View>
        {item.archived && (
          <Alert>
            Archived: hidden from your wardrobe. Restore it to use it again.
          </Alert>
        )}
        <Select
          label="Status"
          value={item.status}
          onChange={(status) => void changeStatus(status)}
          options={reference.statuses.map((status) => ({
            value: status.id,
            label: status.name,
          }))}
        />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
          <Button
            label="Edit"
            icon={<Pencil size={20} color={colors["on-ink"]} aria-hidden />}
            onPress={() =>
              router.push({
                pathname: "/item/edit/[id]",
                params: { id: item.id },
              })
            }
          />
          {!item.archived && wearable && (
            <Button
              label="What goes with this?"
              variant="secondary"
              onPress={() =>
                router.push({ pathname: "/suggest", params: { with: item.id } })
              }
            />
          )}
          <Button
            label={item.archived ? "Restore" : "Archive"}
            variant="secondary"
            loading={archive.isPending}
            onPress={() => void toggleArchive()}
          />
          <Button
            label="Delete"
            variant="quiet"
            loading={remove.isPending}
            onPress={confirmDelete}
          />
        </View>
        <View style={{ gap: space[2] }}>
          {facts
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <View key={label} style={{ gap: 2 }}>
                <AppText variant="small" color="ink-soft">
                  {label}
                </AppText>
                <AppText>{value}</AppText>
              </View>
            ))}
        </View>
        <Card>
          <AppText variant="title" accessibilityRole="header">
            Wear
          </AppText>
          <AppText color="ink-soft">
            {item.wear_count && item.last_worn_on
              ? `Worn ${item.wear_count} ${item.wear_count === 1 ? "time" : "times"}, last ${dayPhrase(item.last_worn_on)}.`
              : "Not worn yet."}
            {wash ? ` ${wash}` : ""}
          </AppText>
          {!item.archived && (
            <MarkWorn
              what={{ item_ids: [item.id] }}
              wornToday={item.last_worn_on === todayIso()}
            />
          )}
          <View style={{ alignSelf: "flex-start" }}>
            <Button
              label="See the wear log"
              variant="quiet"
              onPress={() => router.push("/worn")}
            />
          </View>
        </Card>
        <ItemOutfits itemId={item.id} />
        <MatchingSet
          item={item}
          colourNames={colourNames}
          categoryNames={categoryNames}
          familyHex={
            new Map(reference.color_families.map((c) => [c.id, c.hex ?? null]))
          }
        />
      </ScrollView>
    </View>
  );
}

/** The item's photo at full size, asked for with the current sign-in. */
function FullPhoto({
  photoId,
  alt,
  hex,
}: {
  photoId: string;
  alt: string;
  hex: string | null;
}) {
  const source = usePhotoSource(photoId, "full");
  return (
    <ItemPhoto photo={source as PhotoSource} alt={alt} kind={null} hex={hex} />
  );
}
