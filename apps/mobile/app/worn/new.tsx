import { useNavigation, useRouter } from "expo-router";
import Check from "lucide-react-native/icons/check";
import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { type ApiProblem, problemFrom } from "../../src/api/errors";
import {
  Alert,
  AppText,
  BackLink,
  Button,
  Skeleton,
  toast,
} from "../../src/components";
import { dayPhrase, todayIso } from "../../src/lib/dates";
import { boardReference } from "../../src/outfits/board";
import { type ChosenItem, ItemThumb } from "../../src/outfits/ItemThumb";
import { useLogWear } from "../../src/outfits/outfits";
import { ReferenceData } from "../../src/outfits/ReferenceData";
import type { Reference } from "../../src/profile/profile";
import { useTheme } from "../../src/theme";
import { SearchBox } from "../../src/wardrobe/SearchBox";
import { NO_FILTERS, useItems } from "../../src/wardrobe/wardrobe";
import {
  dayProblem,
  wearBody,
  type WearDetails,
  WearFields,
} from "../../src/worn/WearFields";

const COLUMNS = 3;

/** Log loose items: what was worn that isn't a saved outfit. */
export default function LogItems() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { space } = useTheme();
  const back = () =>
    router.canGoBack() ? router.back() : router.replace("/worn");
  return (
    <ReferenceData>
      {(reference) => (
        <KeyboardAvoidingView
          style={{ flex: 1, paddingTop: insets.top }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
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
              label="Wear log"
              accessibilityLabel="Back to the wear log"
              onPress={back}
            />
            <View style={{ gap: space[0] }}>
              <AppText variant="heading" accessibilityRole="header">
                Log what you wore
              </AppText>
              <AppText color="ink-soft">
                Choose the pieces. For a saved outfit, use “I wore this today”
                on its page instead.
              </AppText>
            </View>
            <LogForm reference={reference} onDone={back} />
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </ReferenceData>
  );
}

function LogForm({
  reference,
  onDone,
}: {
  reference: Reference;
  onDone: () => void;
}) {
  const { space } = useTheme();
  const navigation = useNavigation();
  const log = useLogWear();
  const [picked, setPicked] = useState<string[]>([]);
  const [details, setDetails] = useState<WearDetails>(() => ({
    day: todayIso(),
    occasion: "",
    note: "",
  }));
  const [problem, setProblem] = useState<ApiProblem | null>(null);

  async function submit() {
    if (log.isPending) return;
    const fields = dayProblem(details.day);
    if (picked.length === 0)
      fields.item_ids = "Choose at least one item you wore.";
    if (Object.keys(fields).length > 0) {
      setProblem({
        code: "invalid_input",
        message: Object.values(fields).join(" "),
        fields,
      });
      return;
    }
    setProblem(null);
    const body = wearBody(details);
    try {
      await log.mutateAsync({ ...body, item_ids: picked });
    } catch (error) {
      setProblem(problemFrom(error));
      return;
    }
    toast.success(
      `Logged ${picked.length} ${picked.length === 1 ? "piece" : "pieces"} ${dayPhrase(body.worn_on)}`,
    );
    // They may have gone elsewhere while it saved.
    if (navigation.isFocused()) onDone();
  }

  return (
    <>
      <View style={{ gap: space[2] }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "baseline",
            gap: space[1],
          }}
        >
          <AppText variant="title" accessibilityRole="header">
            What you wore
          </AppText>
          <AppText color="ink-soft" accessibilityLiveRegion="polite">
            {`${picked.length} chosen`}
          </AppText>
        </View>
        <PieceGrid
          familyHex={boardReference(reference).familyHex}
          picked={picked}
          onToggle={(id) =>
            setPicked((now) =>
              now.includes(id) ? now.filter((one) => one !== id) : [...now, id],
            )
          }
        />
      </View>
      <WearFields
        value={details}
        onChange={setDetails}
        reference={reference}
        errors={problem?.fields}
      />
      {/* By the button, since the pieces and the day may be a screen away. */}
      {problem && <Alert tone="error">{problem.message}</Alert>}
      <Button
        label="Log what I wore"
        loading={log.isPending}
        onPress={() => void submit()}
      />
    </>
  );
}

/** The wardrobe by type, to search and tick. What's ticked stays ticked while searching. */
function PieceGrid({
  familyHex,
  picked,
  onToggle,
}: {
  familyHex: Map<string, string | null>;
  picked: string[];
  onToggle: (id: string) => void;
}) {
  const { space } = useTheme();
  const { width } = useWindowDimensions();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const items = useItems({ ...NO_FILTERS, sort: "category", q });
  const shown = items.data?.pages.flatMap((page) => page.items) ?? [];
  const size = Math.floor(
    (Math.min(width, 720) - 2 * space[4] - (COLUMNS - 1) * space[2]) / COLUMNS,
  );

  // Search as the person types, once they pause.
  useEffect(() => {
    const timer = setTimeout(() => setQ(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  return (
    <View style={{ gap: space[2] }}>
      <SearchBox
        value={search}
        onChangeText={setSearch}
        placeholder="Search your wardrobe"
      />
      {items.isError && !items.data ? (
        <View style={{ gap: space[1], alignItems: "flex-start" }}>
          <AppText color="ink-soft">Couldn&apos;t load your pieces.</AppText>
          <Button
            label="Try again"
            variant="secondary"
            onPress={() => void items.refetch()}
          />
        </View>
      ) : !items.data ? (
        <View accessible accessibilityLabel="Loading your pieces">
          <Skeleton height={size * 2} />
        </View>
      ) : shown.length === 0 ? (
        <AppText color="ink-soft">
          {q.trim()
            ? "Nothing in your wardrobe matches that."
            : "Your wardrobe is empty. Add what you own first."}
        </AppText>
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
          {shown.map((item) => (
            <Tile
              key={item.id}
              item={item}
              size={size}
              on={picked.includes(item.id)}
              familyHex={familyHex}
              onPress={() => onToggle(item.id)}
            />
          ))}
        </View>
      )}
      {items.isFetchNextPageError && (
        <Alert tone="error">Couldn&apos;t load more pieces.</Alert>
      )}
      {items.hasNextPage && (
        <View style={{ alignSelf: "flex-start" }}>
          <Button
            label="Show more"
            variant="quiet"
            loading={items.isFetchingNextPage}
            onPress={() => void items.fetchNextPage()}
          />
        </View>
      )}
    </View>
  );
}

function Tile({
  item,
  size,
  on,
  familyHex,
  onPress,
}: {
  item: ChosenItem;
  size: number;
  on: boolean;
  familyHex: Map<string, string | null>;
  onPress: () => void;
}) {
  const { colors, radius, space } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityLabel={item.display_name}
      accessibilityState={{ checked: on }}
      style={({ pressed }) => ({
        width: size,
        gap: space[0],
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <View
        style={{
          borderRadius: radius.control,
          borderWidth: 2,
          borderColor: on ? colors.denim : "transparent",
        }}
      >
        <ItemThumb item={item} familyHex={familyHex} size={size - 4} />
      </View>
      {on && (
        <View
          style={{
            position: "absolute",
            top: 6,
            right: 6,
            width: 24,
            height: 24,
            borderRadius: 12,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: colors.denim,
          }}
        >
          <Check size={16} color={colors["on-ink"]} />
        </View>
      )}
      <AppText variant="small" numberOfLines={2}>
        {item.display_name}
      </AppText>
    </Pressable>
  );
}
