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

import type { ApiProblem } from "../api/errors";
import {
  Alert,
  AppText,
  Button,
  Fieldset,
  FilterChip,
  ItemPhoto,
  RadioGroup,
  Select,
  Switch,
  TextField,
} from "../components";
import {
  AMOUNT_ERROR,
  MAX_RUPEES,
  paiseToRupeesText,
  rupeesToPaise,
} from "../lib/money";
import { type Profile, type Reference, toggle } from "../profile/profile";
import { useTheme } from "../theme";
import { categoriesFor, WARMTH } from "../wardrobe/ItemForm";
import { PhotoPicker } from "../wardrobe/PhotoPicker";
import type { PhotoRef } from "../wardrobe/photos";
import type { Category } from "../wardrobe/wardrobe";
import type { Candidate, LinkPreview, NewCandidate } from "./shopping";

type Props = {
  reference: Reference;
  categories: Category[];
  profile: Profile;
  /** The one being edited; left out when adding one. */
  candidate?: Candidate;
  /** What a pasted page said, for the person to check. A new one fills the form again. */
  preview?: LinkPreview;
  saving: boolean;
  /** The back link, the title, and the link reader, scrolled with the form. */
  header: ReactNode;
  onSubmit: (body: NewCandidate) => Promise<ApiProblem | null>;
};

type Draft = {
  category_id: string;
  color_primary: string;
  color_hex: string | null;
  name: string;
  brand: string;
  url: string;
  size_label: string;
  price: string;
  target_price: string;
  pattern: string;
  fabric: string;
  fit: string;
  // Empty means "the category's default".
  formality: string;
  warmth: string;
  seasons: string[];
  notes: string;
};

function draftFrom(candidate?: Candidate): Draft {
  return {
    category_id: candidate?.category_id ?? "",
    color_primary: candidate?.color_primary ?? "",
    color_hex: candidate?.color_hex ?? null,
    name: candidate?.name ?? "",
    brand: candidate?.brand ?? "",
    url: candidate?.url ?? "",
    size_label: candidate?.size_label ?? "",
    price: paiseToRupeesText(candidate?.price),
    target_price: paiseToRupeesText(candidate?.target_price),
    pattern: candidate?.pattern ?? "solid",
    fabric: candidate?.fabric ?? "",
    fit: candidate?.fit ?? "",
    formality: candidate ? String(candidate.formality) : "",
    warmth: candidate ? String(candidate.warmth) : "",
    seasons: candidate?.seasons ?? [],
    notes: candidate?.notes ?? "",
  };
}

/** The form after reading a page: a fresh start with what the page said. */
function draftFromPage(preview: LinkPreview): Draft {
  const draft = { ...draftFrom(), url: preview.url };
  if (preview.outcome !== "ok") return draft;
  return {
    ...draft,
    name: preview.title?.slice(0, 100) ?? "",
    brand: preview.brand ?? "",
    price: paiseToRupeesText(preview.price),
    category_id: preview.category_id ?? "",
    color_primary: preview.color_primary ?? "",
    fabric: preview.fabric ?? "",
  };
}

/** The shop's picture, unless its address is longer than the API keeps. */
function pictureFrom({ outcome, image_url }: LinkPreview): string | null {
  return outcome === "ok" && image_url && image_url.length <= 500
    ? image_url
    : null;
}

/** The fields shown before More details is opened. */
const FIRST_FIELDS = new Set([
  "photo_id",
  "color_primary",
  "category_id",
  "price",
  "url",
]);

/**
 * Describe something the person is thinking of buying, as the website's candidate-form.tsx: a
 * colour and a category are enough to say what it would add.
 */
export function CandidateForm({
  reference,
  categories,
  profile,
  candidate,
  preview,
  saving,
  header,
  onSubmit,
}: Props) {
  const { colors, radius, space } = useTheme();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [draft, setDraft] = useState<Draft>(() => draftFrom(candidate));
  const [imageUrl, setImageUrl] = useState(candidate?.image_url ?? null);
  const [photo, setPhoto] = useState<PhotoRef | null>(candidate?.photo ?? null);
  const [photoChanged, setPhotoChanged] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  // The measured colour from before the newest photo, for going back to the one before it.
  const [hexBefore, setHexBefore] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [more, setMore] = useState(Boolean(candidate));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<ApiProblem | null>(null);
  // A second tap while saving would add it twice.
  const sending = useRef(false);

  // Set while drawing, as React advises for state that follows a prop: the link reader sits in
  // this form's own scroll area, so the form can't be mounted again without losing it.
  const [filledFrom, setFilledFrom] = useState(preview);
  const [fills, setFills] = useState(0);
  if (preview && preview !== filledFrom) {
    setFilledFrom(preview);
    setFills(fills + 1);
    setDraft(draftFromPage(preview));
    setImageUrl(pictureFrom(preview));
    setPhoto(null);
    setPhotoChanged(false);
    setMore(true);
    setErrors({});
    setProblem(null);
  }

  // The upload finishes later; by then the person may have picked a colour themselves.
  const latest = useRef(draft);
  useEffect(() => {
    latest.current = draft;
  }, [draft]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const offered = useMemo(() => {
    const list = categoriesFor(categories, profile.sections, showAll);
    const own = categories.find((c) => c.id === draft.category_id);
    const shown = own && !list.includes(own) ? [own, ...list] : list;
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
  const toTop = () => scroll.current?.scrollTo({ y: 0, animated: true });

  async function submit() {
    if (sending.current) return;
    const found: Record<string, string> = {};
    if (!draft.category_id)
      found.category_id = "Choose what kind of thing it is.";
    if (!draft.color_primary) found.color_primary = "Choose its main colour.";
    const price = rupeesToPaise(draft.price);
    const target = rupeesToPaise(draft.target_price);
    for (const [name, value] of [
      ["price", price],
      ["target_price", target],
    ] as const) {
      if (value !== null && (Number.isNaN(value) || value > MAX_RUPEES * 100))
        found[name] = AMOUNT_ERROR;
    }
    const url = draft.url.trim();
    if (url && !/^https?:\/\//i.test(url))
      found.url = "Paste a link that starts with https://.";
    setErrors(found);
    setProblem(null);
    if (Object.keys(found).length > 0) {
      toTop();
      return;
    }

    const body: NewCandidate = {
      // "From a link" only when the page's details were actually read.
      source: preview?.outcome === "ok" ? "link" : "manual",
      image_url: imageUrl,
      category_id: draft.category_id,
      color_primary: draft.color_primary,
      color_hex: draft.color_hex,
      name: draft.name.trim() || null,
      brand: draft.brand.trim() || null,
      url: url || null,
      size_label: draft.size_label.trim() || null,
      price,
      target_price: target,
      pattern: draft.pattern,
      fabric: draft.fabric || null,
      fit: draft.fit || null,
      seasons: draft.seasons,
      notes: draft.notes.trim() || null,
    };
    // Left out, these come from the category.
    if (draft.formality) body.formality = Number(draft.formality);
    if (draft.warmth) body.warmth = Number(draft.warmth);
    if (photo && (!candidate || photoChanged)) body.photo_id = photo.id;
    if (candidate && photoChanged && !photo) body.photo_id = null;

    sending.current = true;
    let failure: ApiProblem | null;
    try {
      failure = await onSubmit(body);
    } finally {
      sending.current = false;
    }
    if (failure) {
      setProblem(failure);
      // A field the API named may be under More details.
      if (Object.keys(failure.fields).some((name) => !FIRST_FIELDS.has(name)))
        setMore(true);
      toTop();
    }
  }

  const fieldError = (name: string) => errors[name] ?? problem?.fields[name];
  const alt =
    [draft.name || colourName, category?.name].filter(Boolean).join(", ") ||
    "The piece";
  const chips = {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space[2],
  } as const;
  const notSet = { value: "", label: "Not set" };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, paddingTop: insets.top }}
      behavior="padding"
    >
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: space[4],
          paddingTop: space[2],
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

        <Fieldset
          legend="Photo (optional)"
          hint="A screenshot from the shop is fine."
          error={problem?.fields.photo_id}
        >
          {imageUrl && !photo && (
            <View style={{ gap: space[1], alignItems: "flex-start" }}>
              <View
                style={{
                  width: 120,
                  height: 120,
                  padding: space[0],
                  borderRadius: radius.card,
                  backgroundColor: colors.tile,
                }}
              >
                <ItemPhoto
                  photo={{ uri: imageUrl }}
                  alt={alt}
                  kind={null}
                  hex={null}
                />
              </View>
              <AppText variant="small" color="ink-soft">
                The shop&apos;s picture, shown from its site.
              </AppText>
              <Button
                label="Don't use it"
                variant="secondary"
                onPress={() => setImageUrl(null)}
              />
            </View>
          )}
          <PhotoPicker
            // A photo still uploading when a page fills the form belongs to what was there before.
            key={fills}
            photo={photo}
            alt={alt}
            onUploaded={(uploaded) => {
              setPhoto(uploaded);
              setPhotoChanged(true);
              setHexBefore(latest.current.color_hex);
              set("color_hex", uploaded.dominant_hex);
              if (uploaded.suggested_color && !latest.current.color_primary) {
                set("color_primary", uploaded.suggested_color);
              }
            }}
            onRestored={(original) => {
              setPhoto(original);
              // The candidate's own photo again is no change, and isn't sent.
              setPhotoChanged(original.id !== candidate?.photo?.id);
              set("color_hex", hexBefore);
            }}
            onBusyChange={setPhotoBusy}
            onRemove={() => {
              setPhoto(null);
              setPhotoChanged(true);
            }}
          />
        </Fieldset>

        <Fieldset legend="Main colour" error={fieldError("color_primary")}>
          <View style={chips}>
            {reference.color_families.map((colour) => (
              <FilterChip
                key={colour.id}
                label={colour.name}
                swatch={colour.hex}
                selected={draft.color_primary === colour.id}
                onPress={() => set("color_primary", colour.id)}
              />
            ))}
          </View>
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

        <TextField
          label="Price, in rupees (optional)"
          testID="candidate-price"
          hint="Kept with today's date, since prices change."
          error={fieldError("price")}
          value={draft.price}
          onChangeText={(text) => set("price", text)}
          keyboardType="decimal-pad"
          autoComplete="off"
        />
        <TextField
          label="Link (optional)"
          error={fieldError("url")}
          value={draft.url}
          onChangeText={(text) => set("url", text)}
          keyboardType="url"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          maxLength={500}
          placeholder="https://"
        />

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
              error={fieldError("name")}
              value={draft.name}
              onChangeText={(text) => set("name", text)}
              maxLength={100}
              autoComplete="off"
            />
            <TextField
              label="Brand (optional)"
              error={fieldError("brand")}
              value={draft.brand}
              onChangeText={(text) => set("brand", text)}
              maxLength={100}
              autoComplete="off"
            />
            <TextField
              label="Size (optional)"
              error={fieldError("size_label")}
              value={draft.size_label}
              onChangeText={(text) => set("size_label", text)}
              maxLength={20}
              autoComplete="off"
              autoCapitalize="characters"
            />
            <TextField
              label="Price you'd pay, in rupees (optional)"
              hint="Your own target, for when it's on sale."
              error={fieldError("target_price")}
              value={draft.target_price}
              onChangeText={(text) => set("target_price", text)}
              keyboardType="decimal-pad"
              autoComplete="off"
            />
            <Fieldset legend="Pattern" error={fieldError("pattern")}>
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
            <Select
              label="Fabric (optional)"
              options={[
                notSet,
                ...reference.fabrics.map((f) => ({
                  value: f.id,
                  label: f.name,
                })),
              ]}
              value={draft.fabric}
              onChange={(id) => set("fabric", id)}
              error={fieldError("fabric")}
            />
            <Select
              label="Fit (optional)"
              options={[
                notSet,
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
              value={
                draft.warmth || (category ? String(category.warmth) : null)
              }
              onChange={(value) => set("warmth", value)}
              error={fieldError("warmth")}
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

        <Button
          label={candidate ? "Save changes" : "Add to shopping list"}
          loading={saving}
          disabled={photoBusy}
          onPress={() => void submit()}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
