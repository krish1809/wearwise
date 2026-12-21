import { useLocalSearchParams, useRouter } from "expo-router";
import Shirt from "lucide-react-native/icons/shirt";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { problemFrom } from "../src/api/errors";
import { usePhotoSource } from "../src/api/photos";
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
  Skeleton,
} from "../src/components";
import { boardReference } from "../src/outfits/board";
import { SuggestionCard } from "../src/outfits/SuggestionCard";
import {
  type Suggestion,
  type Suggestions,
  useSuggest,
} from "../src/outfits/suggestions";
import {
  type Profile,
  type Reference,
  useProfile,
  useReference,
} from "../src/profile/profile";
import { Screen, Waiting } from "../src/startup/StartGate";
import { useTheme } from "../src/theme";
import { useItem } from "../src/wardrobe/wardrobe";

const COUNT = 6;
const NONE_FIT = "No outfit fits yet";

/** What the wardrobe lacks, when no outfit fits. */
const missingLines = ({ missing }: Suggestions) =>
  missing.map(({ text }) => text).join("\n") ||
  "Add more items, and try again.";

/** Suggest outfits, as on the website; with `?with=<item>`, outfits built around that piece. */
export default function Suggest() {
  const params = useLocalSearchParams<{ with?: string }>();
  const anchorId = params.with ?? null;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { space } = useTheme();
  const reference = useReference();
  const profile = useProfile();

  // A refresh that fails in the background leaves what's already here.
  if (
    (reference.isError && !reference.data) ||
    (profile.isError && !profile.data)
  ) {
    return (
      <Screen>
        <ErrorState
          title="Couldn't load this page"
          message="Check your connection and try again."
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => {
                void reference.refetch();
                void profile.refetch();
              }}
            />
          }
        />
      </Screen>
    );
  }
  if (!reference.data || !profile.data) return <Waiting />;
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
        <BackLink
          label={anchorId ? "Item" : "Home"}
          accessibilityLabel={anchorId ? "Back to the item" : "Back to Home"}
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace("/")
          }
        />
        <AppText variant="heading" accessibilityRole="header">
          {anchorId ? "What goes with this?" : "Suggest outfits"}
        </AppText>
        <Suggester
          reference={reference.data}
          profile={profile.data}
          anchorId={anchorId}
        />
      </ScrollView>
    </View>
  );
}

/** The first occasion the person said they dress for, if any. */
function firstOccasion(reference: Reference, profile: Profile): string {
  const known = new Set(reference.occasions.map((o) => o.id));
  return profile.occasion_ids.find((id) => known.has(id)) ?? "";
}

const choices = (list: { id: string; name: string }[]) =>
  list.map(({ id, name }) => ({ value: id, label: name }));

function Suggester({
  reference,
  profile,
  anchorId,
}: {
  reference: Reference;
  profile: Profile;
  anchorId: string | null;
}) {
  const { space, colors } = useTheme();
  const router = useRouter();
  // Built around a piece, the occasion is optional: the piece sets the level of dress.
  const [occasion, setOccasion] = useState(
    anchorId ? "" : firstOccasion(reference, profile),
  );
  const [season, setSeason] = useState("");
  const [style, setStyle] = useState("");
  const [results, setResults] = useState<Suggestions | null>(null);
  const [error, setError] = useState<string | null>(null);
  const suggest = useSuggest();
  const started = useRef(false);
  const { slots, familyHex } = boardReference(reference);
  const occasions = new Map(reference.occasions.map((o) => [o.id, o.name]));
  const seasonNames = new Map(reference.seasons.map((s) => [s.id, s.name]));

  async function run() {
    setError(null);
    try {
      const found = await suggest.mutateAsync({
        occasion_id: occasion || null,
        season: season || null,
        style_id: style || null,
        anchor_item_ids: anchorId ? [anchorId] : [],
        count: COUNT,
      });
      setResults(found);
      // Said out loud, since live regions only work on Android.
      AccessibilityInfo.announceForAccessibility(
        found.suggestions.length > 0
          ? countLine(found)
          : `${NONE_FIT}. ${missingLines(found)}`,
      );
    } catch (failure) {
      setError(problemFrom(failure).message);
    }
  }

  // Suggest straight away when the occasion is known, or a piece sets the level; once only.
  const ready = Boolean(occasion || anchorId);
  useEffect(() => {
    if (started.current || !ready) return;
    started.current = true;
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** How many outfits came back, and for which season. */
  function countLine({ suggestions, season: suggested }: Suggestions) {
    const outfits = suggestions.length === 1 ? "outfit" : "outfits";
    return `${suggestions.length} ${outfits}. Season: ${seasonNames.get(suggested) ?? suggested}.`;
  }

  function change(id: string, changed: Partial<Suggestion>) {
    setResults(
      (current) =>
        current && {
          ...current,
          suggestions: current.suggestions.map((s) =>
            s.id === id ? { ...s, ...changed } : s,
          ),
        },
    );
  }

  const shown = results?.suggestions ?? [];
  const missing = results?.missing.map(({ text }) => text) ?? [];

  return (
    <>
      {anchorId && <AnchorPiece id={anchorId} familyHex={familyHex} />}
      <View style={{ gap: space[3] }}>
        <Select
          label={anchorId ? "Occasion (optional)" : "Occasion"}
          placeholder="Choose an occasion"
          options={[
            ...(anchorId ? [{ value: "", label: "Any occasion" }] : []),
            ...choices(reference.occasions),
          ]}
          value={occasion}
          onChange={setOccasion}
        />
        <Select
          label="Season"
          options={[
            { value: "", label: "This season" },
            ...choices(reference.seasons),
          ]}
          value={season}
          onChange={setSeason}
        />
        <Select
          label="Style"
          options={[
            {
              value: "",
              label:
                profile.style_profile_ids.length > 0
                  ? "Your styles"
                  : "Any style",
            },
            ...choices(reference.style_profiles),
          ]}
          value={style}
          onChange={setStyle}
        />
        <Button
          label={results ? "Suggest again" : "Suggest outfits"}
          loading={suggest.isPending}
          disabled={!ready}
          onPress={() => void run()}
        />
      </View>

      {suggest.isPending ? (
        <View
          accessible
          accessibilityLabel="Finding outfits"
          accessibilityLiveRegion="polite"
          style={{ gap: space[4] }}
        >
          <Skeleton height={320} rounded="card" />
          <Skeleton height={320} rounded="card" />
        </View>
      ) : error ? (
        <ErrorState
          title="Couldn't suggest outfits"
          message={error}
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => void run()}
            />
          }
        />
      ) : !results ? (
        <AppText color="ink-soft">
          Choose an occasion, and WearWise suggests outfits from what you have.
        </AppText>
      ) : (
        <>
          {results.note && <Alert>{results.note}</Alert>}
          {shown.length === 0 ? (
            <EmptyState
              icon={<Shirt size={32} color={colors["ink-soft"]} />}
              title={NONE_FIT}
              message={missingLines(results)}
              action={
                <Button
                  label="Add an item"
                  onPress={() => router.push("/item/new")}
                />
              }
            />
          ) : (
            <>
              <View style={{ gap: space[1] }}>
                <AppText color="ink-soft">{countLine(results)}</AppText>
                {results.compromise &&
                  missing.map((text) => (
                    <AppText key={text} variant="small" color="ink-soft">
                      {text}
                    </AppText>
                  ))}
                <AppText variant="small" color="ink-soft">
                  Swipe an outfit right to like it, or left to dislike it.
                </AppText>
              </View>
              <View style={{ gap: space[6] }}>
                {shown.map((suggestion) => (
                  <SuggestionCard
                    key={suggestion.id}
                    suggestion={suggestion}
                    slots={slots}
                    familyHex={familyHex}
                    occasionName={
                      suggestion.occasion_id
                        ? occasions.get(suggestion.occasion_id)
                        : undefined
                    }
                    onChange={(changed) => change(suggestion.id, changed)}
                  />
                ))}
              </View>
            </>
          )}
        </>
      )}
    </>
  );
}

/** The piece every suggestion is built around. */
function AnchorPiece({
  id,
  familyHex,
}: {
  id: string;
  familyHex: Map<string, string | null>;
}) {
  const { colors, radius, space } = useTheme();
  const { data: piece } = useItem(id);
  if (!piece) return null;
  const alt = piece.display_name;
  const hex = piece.color_hex ?? familyHex.get(piece.color_primary) ?? null;
  return (
    <Card>
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}
      >
        <View
          style={{
            width: 56,
            height: 56,
            padding: space[0],
            alignItems: "center",
            justifyContent: "center",
            borderRadius: radius.control,
            backgroundColor: colors.tile,
          }}
        >
          {piece.photo ? (
            <AnchorPhoto photoId={piece.photo.id} alt={alt} hex={hex} />
          ) : (
            <ItemPhoto photo={null} alt={alt} hex={hex} />
          )}
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="small" color="ink-soft">
            Built around
          </AppText>
          <AppText variant="label" numberOfLines={1}>
            {piece.display_name}
          </AppText>
        </View>
      </View>
    </Card>
  );
}

function AnchorPhoto({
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
