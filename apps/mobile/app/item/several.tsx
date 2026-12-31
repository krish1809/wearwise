import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import Eraser from "lucide-react-native/icons/eraser";
import ImagePlus from "lucide-react-native/icons/image-plus";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import Undo2 from "lucide-react-native/icons/undo-2";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { usePhotoSource } from "../../src/api/photos";
import {
  Alert,
  AppText,
  BackLink,
  Button,
  Card,
  ItemPhoto,
  type PhotoSource,
  Select,
  Switch,
  toast,
} from "../../src/components";
import type { Profile, Reference } from "../../src/profile/profile";
import { useTheme } from "../../src/theme";
import { categoriesFor } from "../../src/wardrobe/ItemForm";
import { ItemFormData } from "../../src/wardrobe/ItemFormData";

import {
  isReady,
  MAX_PIECES,
  type Piece,
  usePieces,
} from "../../src/wardrobe/several";
import type { Category } from "../../src/wardrobe/wardrobe";

const NOT_OPENED =
  "Your phone couldn't open one of those photos, so none were added. Choose them again, a few at a time.";

const items = (count: number) => `${count} ${count === 1 ? "item" : "items"}`;

/** Add several items from their photos, as the website's /wardrobe/add-several. */
export default function SeveralScreen() {
  return <ItemFormData>{(data) => <AddSeveral {...data} />}</ItemFormData>;
}

type Lists = {
  reference: Reference;
  categories: Category[];
  profile: Profile;
};

function AddSeveral({ reference, categories, profile }: Lists) {
  const { colors, space } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { pieces, saving, add, change, retry, clean, restore, remove, save } =
    usePieces();
  const [showAll, setShowAll] = useState(false);
  const [leftOut, setLeftOut] = useState(0);
  // After a press on "Add", what's still missing is pointed out.
  const [checked, setChecked] = useState(false);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const waiting = pieces.filter((piece) => piece.work).length;
  const ready = pieces.filter(isReady).length;
  const cleanable = pieces.filter(
    (p) => p.photo && !p.work && !p.before && !p.unsure,
  );
  const back = () =>
    router.canGoBack() ? router.back() : router.replace("/wardrobe");

  // Grouped as the item form's list is: tops, then bottoms, and so on.
  const order = new Map(reference.category_groups.map((g, i) => [g.id, i]));
  const offered = categoriesFor(categories, profile.sections, showAll);
  const optionsFor = (chosen: string) =>
    categories
      .filter((c) => c.id === chosen || offered.includes(c))
      .sort(
        (a, b) => (order.get(a.group_id) ?? 99) - (order.get(b.group_id) ?? 99),
      )
      .map((c) => ({ value: c.id, label: c.name }));

  async function choose() {
    setError(null);
    setPicking(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        orderedSelection: true,
        selectionLimit: MAX_PIECES - pieces.length,
        // The photo is drawn again before upload; full quality here so it's only compressed once.
        quality: 1,
        exif: false,
      });
      if (!result.canceled) {
        // Some phones' pickers don't keep to the limit.
        setLeftOut(add(result.assets));
        setChecked(false);
      }
    } catch (failure) {
      console.warn("Photo picker failed", failure);
      setError(NOT_OPENED);
    }
    setPicking(false);
  }

  async function submit() {
    setChecked(true);
    if (ready === 0) return;
    const { added, done } = await save();
    if (added > 0) toast.success(`${items(added)} added`);
    if (done) back();
  }

  return (
    <ScrollView
      contentContainerStyle={{
        padding: space[4],
        paddingTop: insets.top + space[3],
        paddingBottom: insets.bottom + space[5],
        gap: space[4],
        width: "100%",
        maxWidth: 560,
        alignSelf: "center",
      }}
    >
      <BackLink
        label="Wardrobe"
        accessibilityLabel="Back to your wardrobe"
        onPress={back}
      />
      <AppText variant="heading" accessibilityRole="header">
        Add several items
      </AppText>
      <AppText color="ink-soft">
        {pieces.length === 0
          ? `Choose up to ${MAX_PIECES} photos at once, one piece in each. Lay each one flat on a plain background.`
          : "Choose a category for each piece and check its colour. You can add the rest, like the brand or the price, later."}
      </AppText>
      <Button
        label={pieces.length === 0 ? "Choose photos" : "Choose more photos"}
        variant={pieces.length === 0 ? "primary" : "secondary"}
        icon={
          <ImagePlus
            size={20}
            color={pieces.length === 0 ? colors["on-ink"] : colors.ink}
            aria-hidden
          />
        }
        disabled={saving || pieces.length >= MAX_PIECES}
        loading={picking}
        onPress={() => void choose()}
      />
      {error && <Alert tone="error">{error}</Alert>}
      {leftOut > 0 && (
        <Alert>
          {`${MAX_PIECES} pieces fit at once, so ${leftOut === 1 ? "1 photo was" : `${leftOut} photos were`} left out. Add these first.`}
        </Alert>
      )}

      {pieces.length > 0 && (
        <>
          <Button
            label="Remove all backgrounds"
            variant="secondary"
            icon={<Eraser size={20} color={colors.ink} aria-hidden />}
            disabled={saving || waiting > 0 || cleanable.length === 0}
            onPress={() => cleanable.forEach(clean)}
          />
          {profile.sections.length > 0 && (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: space[3],
                minHeight: 44,
              }}
            >
              <Switch
                value={showAll}
                onValueChange={setShowAll}
                accessibilityLabel="Show all categories"
              />
              <AppText>Show all categories</AppText>
            </View>
          )}
          <AppText color="ink-soft" accessibilityLiveRegion="polite">
            {picking
              ? "Getting your photos ready…"
              : waiting > 0
                ? `Working on the photos: ${waiting} to go. You can fill in the rest meanwhile.`
                : `${items(pieces.length)} on the list, ${ready} ready to add.`}
          </AppText>
          {pieces.map((piece, index) => (
            <PieceCard
              key={piece.key}
              number={index + 1}
              piece={piece}
              colours={reference.color_families}
              options={optionsFor(piece.category_id)}
              checked={checked}
              disabled={saving}
              onChange={(update) =>
                change(piece.key, (p) => ({ ...p, ...update }))
              }
              onRetry={() => retry(piece)}
              onClean={() => clean(piece)}
              onRestore={() => restore(piece.key)}
              onRemove={() => remove(piece.key)}
            />
          ))}
          {checked && !saving && ready < pieces.length && (
            <Alert tone="error">
              {ready === 0
                ? "Nothing is ready to add yet. Check the pieces above."
                : "Some pieces aren't ready to add. Check them above."}
            </Alert>
          )}
          <Button
            label={ready > 0 ? `Add ${items(ready)}` : "Add items"}
            loading={saving}
            // The phone may still be preparing the photos just chosen.
            disabled={picking}
            onPress={() => void submit()}
          />
        </>
      )}
    </ScrollView>
  );
}

type PieceCardProps = {
  number: number;
  piece: Piece;
  colours: Reference["color_families"];
  options: { value: string; label: string }[];
  checked: boolean;
  disabled: boolean;
  onChange: (
    update: Partial<Pick<Piece, "category_id" | "color_primary">>,
  ) => void;
  onRetry: () => void;
  onClean: () => void;
  onRestore: () => void;
  onRemove: () => void;
};

function PieceCard({
  number,
  piece,
  colours,
  options,
  checked,
  disabled,
  onChange,
  onRetry,
  onClean,
  onRestore,
  onRemove,
}: PieceCardProps) {
  const { colors, radius, space } = useTheme();
  const title = `Piece ${number}`;
  const missing = checked && !piece.work;
  return (
    <Card>
      <View style={{ gap: space[3] }}>
        <View style={{ flexDirection: "row", gap: space[3] }}>
          <View
            style={{
              width: 96,
              aspectRatio: 3 / 4,
              borderRadius: radius.control,
              backgroundColor: colors.tile,
              padding: space[1],
            }}
          >
            {piece.photo ? (
              <SavedPhoto id={piece.photo.id} alt={title} />
            ) : (
              <ItemPhoto
                photo={{ uri: piece.asset.uri }}
                alt={title}
                kind={null}
                hex={null}
              />
            )}
          </View>
          <View style={{ flex: 1, gap: space[2] }}>
            <AppText variant="label" accessibilityRole="header">
              {title}
            </AppText>
            <Select
              label="Category"
              accessibilityLabel={`Category for piece ${number}`}
              placeholder="Choose a category"
              options={options}
              value={piece.category_id || null}
              onChange={(id) => onChange({ category_id: id })}
              disabled={disabled}
              error={
                checked && !piece.category_id
                  ? "Choose what kind of item it is."
                  : undefined
              }
            />
            <Select
              label="Main colour"
              accessibilityLabel={`Main colour for piece ${number}`}
              placeholder="Choose a colour"
              options={colours.map((c) => ({ value: c.id, label: c.name }))}
              value={piece.color_primary || null}
              onChange={(id) => onChange({ color_primary: id })}
              disabled={disabled}
              error={
                missing && !piece.color_primary
                  ? "Choose its main colour."
                  : undefined
              }
            />
            {piece.suggested && piece.suggested === piece.color_primary && (
              <AppText variant="small" color="ink-soft">
                Suggested from the photo. Change it if it&apos;s wrong.
              </AppText>
            )}
          </View>
        </View>
        {piece.problem && (
          <AppText
            color="skip"
            accessibilityRole="alert"
            accessibilityLiveRegion="assertive"
          >
            {piece.problem}
          </AppText>
        )}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
          {piece.work === "upload" ? (
            <Button
              label="Uploading"
              variant="secondary"
              loading
              onPress={() => {}}
            />
          ) : !piece.photo ? (
            <Button
              label="Try again"
              accessibilityLabel={`Try piece ${number} again`}
              variant="secondary"
              icon={<RotateCw size={20} color={colors.ink} aria-hidden />}
              disabled={disabled}
              onPress={onRetry}
            />
          ) : piece.before ? (
            <Button
              label="Use the original"
              accessibilityLabel={`Use the original for piece ${number}`}
              variant="secondary"
              icon={<Undo2 size={20} color={colors.ink} aria-hidden />}
              disabled={disabled || piece.unsure}
              onPress={onRestore}
            />
          ) : (
            <Button
              label="Remove background"
              accessibilityLabel={`Remove background from piece ${number}`}
              variant="secondary"
              icon={<Eraser size={20} color={colors.ink} aria-hidden />}
              disabled={disabled || piece.unsure}
              loading={piece.work === "clean"}
              onPress={onClean}
            />
          )}
          <Button
            label="Remove"
            accessibilityLabel={`Take piece ${number} off the list`}
            variant="quiet"
            disabled={disabled}
            onPress={onRemove}
          />
        </View>
      </View>
    </Card>
  );
}

function SavedPhoto({ id, alt }: { id: string; alt: string }) {
  const source = usePhotoSource(id, "thumb");
  return (
    <ItemPhoto photo={source as PhotoSource} alt={alt} kind={null} hex={null} />
  );
}
