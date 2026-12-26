import { useRouter } from "expo-router";
import Check from "lucide-react-native/icons/check";
import X from "lucide-react-native/icons/x";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { problemFrom } from "../src/api/errors";
import {
  Alert,
  AppText,
  BackLink,
  Button,
  Card,
  OutfitBoard,
  Skeleton,
  toast,
} from "../src/components";
import { boardReference, useBoardPieces } from "../src/outfits/board";
import { type ChosenItem, ItemThumb } from "../src/outfits/ItemThumb";
import {
  type Remix as Remixed,
  useCreateOutfit,
  useRemix,
} from "../src/outfits/outfits";
import { PieceTray } from "../src/outfits/PieceTray";
import { ReferenceData } from "../src/outfits/ReferenceData";
import type { Reference } from "../src/profile/profile";
import { useTheme } from "../src/theme";

const MAX = 10;

/** Remix, as on the website: a few pieces, and every good outfit they make on their own. */
export default function Remix() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { space } = useTheme();
  return (
    <ReferenceData>
      {(reference) => (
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
              label="Outfits"
              accessibilityLabel="Back to your outfits"
              onPress={() =>
                router.canGoBack() ? router.back() : router.replace("/outfits")
              }
            />
            <View style={{ gap: space[0] }}>
              <AppText variant="heading" accessibilityRole="header">
                Remix
              </AppText>
              <AppText color="ink-soft">
                {`Pick up to ${MAX} pieces and see the good outfits they make on their own, for each occasion you dress for. Handy for packing, or a week from a small rail.`}
              </AppText>
            </View>
            <RemixBoard reference={reference} />
          </ScrollView>
        </View>
      )}
    </ReferenceData>
  );
}

function RemixBoard({ reference }: { reference: Reference }) {
  const { colors, space } = useTheme();
  const [chosen, setChosen] = useState<ChosenItem[]>([]);
  const ids = chosen.map((item) => item.id);
  const remix = useRemix(ids);
  const { familyHex } = boardReference(reference);

  function add(item: ChosenItem) {
    if (ids.includes(item.id)) return;
    if (chosen.length >= MAX) {
      toast(`Up to ${MAX} pieces. Take one out to add another.`);
      return;
    }
    setChosen([...chosen, item]);
  }
  const remove = (item: ChosenItem) =>
    setChosen(chosen.filter(({ id }) => id !== item.id));

  return (
    <>
      <PieceTray
        slots={reference.slots.filter((slot) => slot.role === "core")}
        chosenIds={ids}
        familyHex={familyHex}
        onAdd={add}
        onRemove={remove}
        chosenLabel="Chosen"
        hint="Press a piece to add it; press it again to take it out."
      />
      <View style={{ gap: space[2] }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            minHeight: 44,
          }}
        >
          <AppText variant="label" accessibilityRole="header">
            {`Chosen (${chosen.length} of ${MAX})`}
          </AppText>
          {chosen.length > 0 && (
            <Button
              label="Clear"
              variant="quiet"
              onPress={() => setChosen([])}
            />
          )}
        </View>
        {chosen.length === 0 ? (
          <AppText variant="small" color="ink-soft">
            Nothing yet. Press pieces above to add them.
          </AppText>
        ) : (
          <View
            style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}
          >
            {chosen.map((item) => (
              <Pressable
                key={item.id}
                onPress={() => remove(item)}
                accessibilityRole="button"
                accessibilityLabel={`Take out ${item.display_name}`}
              >
                <ItemThumb item={item} familyHex={familyHex} size={64} />
                <View
                  style={{
                    position: "absolute",
                    top: -6,
                    right: -6,
                    width: 20,
                    height: 20,
                    borderRadius: 10,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: colors.ink,
                  }}
                >
                  <X size={12} color={colors["on-ink"]} />
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </View>
      {chosen.length < 2 ? (
        <Card>
          <AppText color="ink-soft">
            Choose at least two pieces: a top and a bottom, say, and some
            footwear.
          </AppText>
        </Card>
      ) : remix.isError ? (
        <View style={{ gap: space[2] }}>
          <Alert tone="error">{problemFrom(remix.error).message}</Alert>
          <Button
            label="Try again"
            variant="secondary"
            onPress={() => void remix.refetch()}
          />
        </View>
      ) : !remix.data ? (
        <View accessible accessibilityLabel="Finding outfits">
          <Skeleton height={192} rounded="card" />
        </View>
      ) : (
        <Results
          remix={remix.data}
          pieces={chosen.length}
          reference={reference}
        />
      )}
    </>
  );
}

function Results({
  remix,
  pieces,
  reference,
}: {
  remix: Remixed;
  pieces: number;
  reference: Reference;
}) {
  const { space } = useTheme();
  const router = useRouter();
  if (remix.needs_occasions) {
    return (
      <View style={{ gap: space[2] }}>
        <Alert>
          Choose the occasions you dress for in your settings to see what these
          pieces make.
        </Alert>
        <Button
          label="Open settings"
          variant="secondary"
          onPress={() => router.push("/settings")}
        />
      </View>
    );
  }
  const season = (
    reference.seasons.find((s) => s.id === remix.season)?.name ?? remix.season
  ).toLowerCase();
  return (
    <View style={{ gap: space[4] }}>
      <AppText variant="label" accessibilityLiveRegion="polite">
        {remix.total === 0
          ? `No good outfit from these ${pieces} pieces yet, for ${season} weather.`
          : `${remix.total} good ${remix.total === 1 ? "outfit" : "outfits"} from ${pieces} pieces, for ${season} weather.`}
      </AppText>
      {remix.groups.map((group) => (
        <Card key={group.occasion_id} style={{ gap: space[2] }}>
          <AppText variant="title" accessibilityRole="header">
            {`${group.occasion_name} · ${group.count}`}
          </AppText>
          {group.outfits.length === 0 ? (
            <AppText variant="small" color="ink-soft">
              Nothing here: these pieces don&apos;t make a good outfit at this
              level of dress.
            </AppText>
          ) : (
            <View style={{ gap: space[4] }}>
              {group.outfits.map((outfit) => (
                <RemixOutfit
                  key={outfit.items.map((item) => item.id).join()}
                  outfit={outfit}
                  occasionId={group.occasion_id}
                  reference={reference}
                />
              ))}
            </View>
          )}
          {group.count > group.outfits.length && group.outfits.length > 0 && (
            <AppText variant="small" color="ink-soft">
              {`The best ${group.outfits.length} of ${group.count}.`}
            </AppText>
          )}
        </Card>
      ))}
    </View>
  );
}

function RemixOutfit({
  outfit,
  occasionId,
  reference,
}: {
  outfit: Remixed["groups"][number]["outfits"][number];
  occasionId: string;
  reference: Reference;
}) {
  const { colors, space } = useTheme();
  const create = useCreateOutfit();
  const [saved, setSaved] = useState(false);
  const pieces = useBoardPieces(
    outfit.items.map((item) => ({ slot: item.slot, item })),
  );
  const names = outfit.items.map((item) => item.display_name).join(", ");

  async function save() {
    try {
      await create.mutateAsync({
        item_ids: outfit.items.map((item) => item.id),
        name: null,
        occasion_id: occasionId,
        is_favorite: false,
      });
      setSaved(true);
      toast.success("Outfit saved");
    } catch (error) {
      toast.error(problemFrom(error).message);
    }
  }

  return (
    <View style={{ gap: space[1] }}>
      <OutfitBoard
        size="small"
        pieces={pieces}
        {...boardReference(reference)}
      />
      <AppText variant="small" color="ink-soft">
        {names}
      </AppText>
      <Button
        label={saved ? "Saved" : "Save"}
        accessibilityLabel={`${saved ? "Saved" : "Save"} ${names}`}
        variant="secondary"
        icon={saved ? <Check size={20} color={colors.ink} /> : undefined}
        disabled={saved}
        loading={create.isPending}
        onPress={() => void save()}
      />
    </View>
  );
}
