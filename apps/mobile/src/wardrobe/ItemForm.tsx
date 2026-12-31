import Sparkles from "lucide-react-native/icons/sparkles";
import {
  type ComponentRef,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { KeyboardAvoidingView, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { type ApiProblem, problemFrom } from "../api/errors";
import {
  Alert,
  AppText,
  Button,
  FilterChip,
  Fieldset,
  RadioGroup,
  Select,
  Switch,
  TextField,
  toast,
} from "../components";
import { isPastOrToday, todayIso } from "../lib/dates";
import {
  AMOUNT_ERROR,
  MAX_RUPEES,
  paiseToRupeesText,
  rupeesToPaise,
} from "../lib/money";
import { type Profile, type Reference, toggle } from "../profile/profile";
import { useTheme } from "../theme";
import { PhotoPicker } from "./PhotoPicker";
import { type PhotoRef, useAIStatus, useTagPhoto } from "./photos";
import type { Category, Item, ItemChanges, NewItem } from "./wardrobe";

type Props = {
  reference: Reference;
  categories: Category[];
  profile: Profile;
  /** The item being edited; left out when adding one. */
  item?: Item;
  saving: boolean;
  /** The back link and the title, scrolled with the form. */
  header: ReactNode;
  /** Called with the whole item when adding, or only what changed when editing. */
  onSubmit: (
    body: NewItem | ItemChanges,
    again: boolean,
  ) => Promise<ApiProblem | null>;
};

type Draft = {
  category_id: string;
  color_primary: string;
  color_secondary: string;
  color_hex: string | null;
  name: string;
  brand: string;
  size_label: string;
  pattern: string;
  fabric: string;
  fit: string;
  // Empty means "the category's default".
  formality: string;
  warmth: string;
  seasons: string[];
  occasion_ids: string[];
  style_tags: string[];
  price: string;
  purchased_on: string;
  status: string;
  wears_before_wash: string;
  notes: string;
};

function draftFrom(item: Item | undefined): Draft {
  return {
    category_id: item?.category_id ?? "",
    color_primary: item?.color_primary ?? "",
    color_secondary: item?.color_secondary ?? "",
    color_hex: item?.color_hex ?? null,
    name: item?.name ?? "",
    brand: item?.brand ?? "",
    size_label: item?.size_label ?? "",
    pattern: item?.pattern ?? "solid",
    fabric: item?.fabric ?? "",
    fit: item?.fit ?? "",
    formality: item ? String(item.formality) : "",
    warmth: item ? String(item.warmth) : "",
    seasons: item?.seasons ?? [],
    occasion_ids: item?.occasion_ids ?? [],
    style_tags: item?.style_tags ?? [],
    price: paiseToRupeesText(item?.price),
    purchased_on: item?.purchased_on ?? "",
    status: item?.status ?? "available",
    wears_before_wash: item
      ? item.wears_before_wash === null
        ? "never"
        : String(item.wears_before_wash)
      : "",
    notes: item?.notes ?? "",
  };
}

/** The fields shown before More details is opened. */
const FIRST_FIELDS = new Set(["photo_id", "color_primary", "category_id"]);
export const WARMTH = [
  "None",
  "Very light",
  "Light",
  "Medium",
  "Warm",
  "Heavy",
];
const WASH_AFTER = [1, 2, 3, 4, 5, 7, 10];
export const DATE_ERROR =
  "Write the date as year-month-day, like 2026-03-14, and not in the future.";

/** The categories for the sections the person shops, unless they ask for all. */
export function categoriesFor(
  all: Category[],
  sections: string[],
  showAll: boolean,
): Category[] {
  if (showAll || sections.length === 0) return all;
  return all.filter(
    (category) =>
      category.custom ||
      category.sections.some((section) => sections.includes(section)),
  );
}

/**
 * Add or edit an item, as the website's item-form.tsx. A photo, a colour, and a category are
 * enough; the rest starts from the category's defaults and sits under "More details".
 */
export function ItemForm({
  reference,
  categories,
  profile,
  item,
  saving,
  header,
  onSubmit,
}: Props) {
  const { colors, space } = useTheme();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [draft, setDraft] = useState<Draft>(() => draftFrom(item));
  const [photo, setPhoto] = useState<PhotoRef | null>(item?.photo ?? null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  // The colours from before the newest photo, for going back to the one before it.
  const [coloursBefore, setColoursBefore] = useState<
    Partial<Pick<Draft, "color_hex" | "color_primary">>
  >({});
  const [suggested, setSuggested] = useState<string | null>(null);
  // Fields the stylist's photo tagging filled in, for the person to check.
  const [tagged, setTagged] = useState<Set<string>>(new Set());
  const aiStatus = useAIStatus();
  const tagPhoto = useTagPhoto();
  // Once the photo suggests a colour, only it shows until the person asks for the rest.
  const [allColours, setAllColours] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const [more, setMore] = useState(Boolean(item));
  const [newTag, setNewTag] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<ApiProblem | null>(null);
  // A second tap while saving would add the item twice.
  const sending = useRef(false);

  // The upload finishes later; by then the person may have picked a colour themselves.
  const latest = useRef(draft);
  useEffect(() => {
    latest.current = draft;
  }, [draft]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const offered = useMemo(() => {
    const list = categoriesFor(categories, profile.sections, showAll);
    // An item's own category stays available even if it's outside the sections shopped.
    const own = categories.find((c) => c.id === draft.category_id);
    const shown = own && !list.includes(own) ? [own, ...list] : list;
    // Grouped as the website's select is: tops, then bottoms, and so on.
    const order = new Map(reference.category_groups.map((g, i) => [g.id, i]));
    return [...shown].sort(
      (a, b) => (order.get(a.group_id) ?? 99) - (order.get(b.group_id) ?? 99),
    );
  }, [
    categories,
    profile.sections,
    showAll,
    draft.category_id,
    reference.category_groups,
  ]);
  const category = categories.find((c) => c.id === draft.category_id);
  const colourName = reference.color_families.find(
    (c) => c.id === draft.color_primary,
  )?.name;
  const styleNames = new Map(
    reference.style_profiles.map((s) => [s.id, s.name]),
  );

  async function fillFromPhoto(photoId: string) {
    try {
      const found = await tagPhoto.mutateAsync(photoId);
      // Worked out here, not inside the state update: React may run that later.
      const fields = Object.entries(found.fields).filter(
        ([name]) => name in draft,
      );
      const filled = new Set(fields.map(([name]) => name));
      setDraft((current) => ({ ...current, ...Object.fromEntries(fields) }));
      setTagged(filled);
      setAllColours(true);
      setSuggested(null);
      if (
        ["pattern", "fabric", "fit", "color_secondary"].some((f) =>
          filled.has(f),
        )
      ) {
        setMore(true);
      }
      toast(
        filled.size > 0
          ? "Filled in from the photo. Check each detail."
          : "Nothing could be read from the photo; fill it in yourself.",
      );
    } catch (error) {
      toast.error(problemFrom(error).message);
    }
  }

  async function submit(again: boolean) {
    if (sending.current) return;
    const found: Record<string, string> = {};
    if (!draft.category_id)
      found.category_id = "Choose what kind of item it is.";
    if (!draft.color_primary) found.color_primary = "Choose its main colour.";
    const price = rupeesToPaise(draft.price);
    if (price !== null && (Number.isNaN(price) || price > MAX_RUPEES * 100)) {
      found.price = AMOUNT_ERROR;
    }
    const purchased = draft.purchased_on.trim();
    if (purchased && !isPastOrToday(purchased)) found.purchased_on = DATE_ERROR;
    setErrors(found);
    setProblem(null);
    if (Object.keys(found).length > 0) {
      if (found.price || found.purchased_on) setMore(true);
      scroll.current?.scrollTo({ y: 0, animated: true });
      return;
    }

    const body: NewItem = {
      category_id: draft.category_id,
      color_primary: draft.color_primary,
      color_secondary: draft.color_secondary || null,
      color_hex: draft.color_hex,
      name: draft.name.trim() || null,
      brand: draft.brand.trim() || null,
      size_label: draft.size_label.trim() || null,
      pattern: draft.pattern,
      fabric: draft.fabric || null,
      fit: draft.fit || null,
      seasons: draft.seasons,
      occasion_ids: draft.occasion_ids,
      style_tags: draft.style_tags,
      price,
      purchased_on: purchased || null,
      status: draft.status,
      notes: draft.notes.trim() || null,
    };
    // Left out, these come from the category.
    if (draft.formality) body.formality = Number(draft.formality);
    if (draft.warmth) body.warmth = Number(draft.warmth);
    if (draft.wears_before_wash) {
      body.wears_before_wash =
        draft.wears_before_wash === "never"
          ? null
          : Number(draft.wears_before_wash);
    }
    if (photo && (!item || photoChanged)) body.photo_id = photo.id;
    const sent: NewItem | ItemChanges =
      item && photoChanged && !photo ? { ...body, photo_id: null } : body;

    sending.current = true;
    let failure: ApiProblem | null;
    try {
      failure = await onSubmit(sent, again);
    } finally {
      sending.current = false;
    }
    if (failure) {
      setProblem(failure);
      // A field the API named may be under More details.
      if (Object.keys(failure.fields).some((name) => !FIRST_FIELDS.has(name)))
        setMore(true);
      scroll.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    if (again) {
      setDraft(draftFrom(undefined));
      setPhoto(null);
      setPhotoChanged(false);
      setSuggested(null);
      setTagged(new Set());
      setAllColours(true);
      setMore(false);
      scroll.current?.scrollTo({ y: 0, animated: false });
    }
  }

  function addTag() {
    const tag = newTag.trim().replace(/\s+/g, " ").toLowerCase();
    if (tag && !draft.style_tags.includes(tag)) {
      set("style_tags", [...draft.style_tags, tag]);
    }
    setNewTag("");
  }

  const fieldError = (name: string) => errors[name] ?? problem?.fields[name];
  const alt = [draft.name || colourName, category?.name]
    .filter(Boolean)
    .join(", ");
  const checkIt = (
    field: string,
    text = "Suggested from the photo: check it.",
  ) => (tagged.has(field) ? text : undefined);
  const chips = {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space[2],
  } as const;
  const colours = allColours
    ? reference.color_families
    : reference.color_families.filter((c) => c.id === draft.color_primary);
  const categoryDefault = (value: number | null | undefined) =>
    value === undefined ? "" : value === null ? "never" : String(value);

  return (
    // On Android too: its window no longer shrinks for the keyboard, which then covers the field.
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: space[4],
          paddingTop: insets.top + space[3],
          paddingBottom: insets.bottom + space[5],
          gap: space[5],
          width: "100%",
          maxWidth: 560,
          alignSelf: "center",
        }}
      >
        {header}
        {problem && <Alert tone="error">{problem.message}</Alert>}
        {Object.keys(errors).length > 0 && !problem && (
          <Alert tone="error">Check the highlighted fields.</Alert>
        )}

        <Fieldset legend="Photo" error={problem?.fields.photo_id}>
          <PhotoPicker
            photo={photo}
            alt={alt || "The item"}
            onUploaded={(uploaded) => {
              setPhoto(uploaded);
              setPhotoChanged(true);
              const { color_hex, color_primary } = latest.current;
              setColoursBefore({ color_hex, color_primary });
              set("color_hex", uploaded.dominant_hex);
              // A colour the person chose stays; one an earlier photo suggested doesn't.
              const suggestion = uploaded.suggested_color;
              if (
                suggestion &&
                (!color_primary || color_primary === suggested)
              ) {
                set("color_primary", suggestion);
                setSuggested(suggestion);
                setAllColours(false);
              }
            }}
            onRestored={(original) => {
              setPhoto(original);
              // The item's own photo again is no change, and isn't sent.
              setPhotoChanged(original.id !== item?.photo?.id);
              set("color_hex", coloursBefore.color_hex ?? null);
              // Only a suggestion is taken back, not a colour chosen since.
              if (suggested && draft.color_primary === suggested) {
                set("color_primary", coloursBefore.color_primary ?? "");
                setSuggested(coloursBefore.color_primary || null);
              }
            }}
            onBusyChange={setPhotoBusy}
            onRemove={() => {
              setPhoto(null);
              setPhotoChanged(true);
            }}
          />
          {photo && aiStatus.data?.available && (
            <View style={{ gap: space[1], alignItems: "flex-start" }}>
              <Button
                label="Fill in from the photo"
                variant="secondary"
                icon={<Sparkles size={20} color={colors.ink} aria-hidden />}
                loading={tagPhoto.isPending}
                onPress={() => void fillFromPhoto(photo.id)}
              />
              <AppText variant="small" color="ink-soft">
                Only the photo is sent to the AI service that suggests the
                details. You check each one before saving.
              </AppText>
            </View>
          )}
        </Fieldset>

        <Fieldset
          legend="Main colour"
          hint={
            (suggested && suggested === draft.color_primary) ||
            tagged.has("color_primary")
              ? "Suggested from the photo. Change it if it's wrong."
              : undefined
          }
          error={fieldError("color_primary")}
        >
          <View style={chips}>
            {colours.map((colour) => (
              <FilterChip
                key={colour.id}
                label={colour.name}
                swatch={colour.hex}
                selected={draft.color_primary === colour.id}
                onPress={() => {
                  set("color_primary", colour.id);
                  if (colour.id !== suggested) setSuggested(null);
                }}
              />
            ))}
          </View>
          {!allColours && (
            <View style={{ alignItems: "flex-start" }}>
              <Button
                label="Other colours"
                variant="quiet"
                onPress={() => setAllColours(true)}
              />
            </View>
          )}
        </Fieldset>

        <View style={{ gap: space[2] }}>
          <Select
            label="Category"
            placeholder="Choose a category"
            options={offered.map((c) => ({ value: c.id, label: c.name }))}
            value={draft.category_id || null}
            onChange={(id) => set("category_id", id)}
            error={fieldError("category_id")}
          />
          {checkIt("category_id") && (
            <AppText variant="small" color="ink-soft">
              {checkIt("category_id")}
            </AppText>
          )}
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
        </View>

        {!more && (
          <View style={{ alignItems: "flex-start" }}>
            <Button
              label="More details"
              variant="quiet"
              onPress={() => setMore(true)}
            />
          </View>
        )}

        {more && (
          <View style={{ gap: space[5] }}>
            <TextField
              label="Name (optional)"
              hint={`Left empty, it's shown as "${[colourName, category?.name.toLowerCase()].filter(Boolean).join(" ") || "colour and category"}".`}
              error={fieldError("name")}
              value={draft.name}
              onChangeText={(text) => set("name", text)}
              maxLength={100}
              autoComplete="off"
            />
            <TextField
              label="Brand (optional)"
              testID="item-brand"
              error={fieldError("brand")}
              value={draft.brand}
              onChangeText={(text) => set("brand", text)}
              maxLength={100}
              autoComplete="off"
            />
            <TextField
              label="Size (optional)"
              hint="As written on the label."
              error={fieldError("size_label")}
              value={draft.size_label}
              onChangeText={(text) => set("size_label", text)}
              maxLength={20}
              autoComplete="off"
              autoCapitalize="characters"
            />
            <Select
              label="Second colour (optional)"
              options={[
                { value: "", label: "None" },
                ...reference.color_families.map((c) => ({
                  value: c.id,
                  label: c.name,
                })),
              ]}
              value={draft.color_secondary}
              onChange={(id) => set("color_secondary", id)}
              error={fieldError("color_secondary")}
            />

            <Fieldset
              legend="Pattern"
              hint={checkIt("pattern")}
              error={fieldError("pattern")}
            >
              <View style={chips}>
                {reference.patterns.map((pattern) => (
                  <FilterChip
                    key={pattern.id}
                    label={pattern.name}
                    selected={draft.pattern === pattern.id}
                    onPress={() => set("pattern", pattern.id)}
                  />
                ))}
              </View>
            </Fieldset>

            <View style={{ gap: space[1] }}>
              <Select
                label="Fabric (optional)"
                options={[
                  { value: "", label: "Not set" },
                  ...reference.fabrics.map((f) => ({
                    value: f.id,
                    label: f.name,
                  })),
                ]}
                value={draft.fabric}
                onChange={(id) => set("fabric", id)}
                error={fieldError("fabric")}
              />
              {checkIt("fabric") && (
                <AppText variant="small" color="ink-soft">
                  A guess from the photo: check the label.
                </AppText>
              )}
            </View>
            <Select
              label="Fit (optional)"
              options={[
                { value: "", label: "Not set" },
                ...reference.fits.map((f) => ({ value: f.id, label: f.name })),
              ]}
              value={draft.fit}
              onChange={(id) => set("fit", id)}
              error={fieldError("fit")}
            />

            <Fieldset
              legend="Formality"
              hint={
                category
                  ? `${category.name} usually: ${reference.formality_levels[category.formality_default - 1]?.name ?? ""}.`
                  : undefined
              }
              error={fieldError("formality")}
            >
              <RadioGroup
                label="Formality"
                options={reference.formality_levels.map((level) => ({
                  value: level.id,
                  label: level.name,
                }))}
                value={
                  draft.formality ||
                  (category ? String(category.formality_default) : null)
                }
                onChange={(value) => set("formality", value)}
              />
            </Fieldset>

            <Select
              label="Warmth"
              placeholder="Choose a category first"
              options={WARMTH.map((label, level) => ({
                value: String(level),
                label,
              }))}
              value={draft.warmth || categoryDefault(category?.warmth) || null}
              onChange={(value) => set("warmth", value)}
              error={fieldError("warmth")}
            />
            <Select
              label="Wash after"
              placeholder="Choose a category first"
              options={[
                ...WASH_AFTER.map((wears) => ({
                  value: String(wears),
                  label: wears === 1 ? "Every wear" : `${wears} wears`,
                })),
                { value: "never", label: "Not on a schedule" },
              ]}
              value={
                draft.wears_before_wash ||
                categoryDefault(category?.wears_before_wash) ||
                null
              }
              onChange={(value) => set("wears_before_wash", value)}
              error={fieldError("wears_before_wash")}
            />

            <Fieldset
              legend="Seasons"
              hint="Leave all off if it works in any season."
              error={fieldError("seasons")}
            >
              <View style={chips}>
                {reference.seasons.map((season) => (
                  <FilterChip
                    key={season.id}
                    label={season.name}
                    selected={draft.seasons.includes(season.id)}
                    onPress={() =>
                      set("seasons", toggle(draft.seasons, season.id))
                    }
                  />
                ))}
              </View>
            </Fieldset>

            <Fieldset legend="Occasions" error={fieldError("occasion_ids")}>
              <View style={chips}>
                {reference.occasions.map((occasion) => (
                  <FilterChip
                    key={occasion.id}
                    label={occasion.name}
                    selected={draft.occasion_ids.includes(occasion.id)}
                    onPress={() =>
                      set(
                        "occasion_ids",
                        toggle(draft.occasion_ids, occasion.id),
                      )
                    }
                  />
                ))}
              </View>
            </Fieldset>

            <Fieldset
              legend="Style tags"
              hint="Styles it belongs to, and any words of your own."
              error={fieldError("style_tags")}
            >
              <View style={chips}>
                {reference.style_profiles.map((style) => (
                  <FilterChip
                    key={style.id}
                    label={style.name}
                    selected={draft.style_tags.includes(style.id)}
                    onPress={() =>
                      set("style_tags", toggle(draft.style_tags, style.id))
                    }
                  />
                ))}
                {draft.style_tags
                  .filter((tag) => !styleNames.has(tag))
                  .map((tag) => (
                    <FilterChip
                      key={tag}
                      label={tag}
                      selected
                      onPress={() =>
                        set("style_tags", toggle(draft.style_tags, tag))
                      }
                    />
                  ))}
              </View>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "flex-end",
                  gap: space[2],
                }}
              >
                <View style={{ flex: 1 }}>
                  <TextField
                    label="New tag"
                    placeholder="Add your own tag"
                    value={newTag}
                    onChangeText={setNewTag}
                    onSubmitEditing={addTag}
                    submitBehavior="submit"
                    returnKeyType="done"
                    maxLength={30}
                    autoComplete="off"
                    autoCapitalize="none"
                  />
                </View>
                <Button label="Add" variant="secondary" onPress={addTag} />
              </View>
            </Fieldset>

            <TextField
              label="Price, in rupees (optional)"
              error={fieldError("price")}
              value={draft.price}
              onChangeText={(text) => set("price", text)}
              keyboardType="decimal-pad"
              autoComplete="off"
            />
            <TextField
              label="Bought on (optional)"
              hint={`Year-month-day, like ${todayIso()}.`}
              error={fieldError("purchased_on")}
              value={draft.purchased_on}
              onChangeText={(text) => set("purchased_on", text)}
              keyboardType="numbers-and-punctuation"
              maxLength={10}
              autoComplete="off"
            />
            <Select
              label="Status"
              options={reference.statuses.map((s) => ({
                value: s.id,
                label: s.name,
              }))}
              value={draft.status}
              onChange={(value) => set("status", value)}
              error={fieldError("status")}
            />
            <TextField
              label="Notes (optional)"
              error={fieldError("notes")}
              value={draft.notes}
              onChangeText={(text) => set("notes", text)}
              maxLength={500}
              multiline
            />
          </View>
        )}

        <View style={{ gap: space[2] }}>
          <Button
            label={item ? "Save changes" : "Add item"}
            loading={saving}
            disabled={photoBusy}
            onPress={() => void submit(false)}
          />
          {!item && (
            <Button
              label="Add and start another"
              variant="secondary"
              disabled={saving || photoBusy}
              onPress={() => void submit(true)}
            />
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
