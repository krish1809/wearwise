import Inbox from "lucide-react-native/icons/inbox";
import Plus from "lucide-react-native/icons/plus";
import Shirt from "lucide-react-native/icons/shirt";
import { type ReactNode, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  AppText,
  type BoardPiece,
  Button,
  Card,
  EmptyState,
  ErrorState,
  FilterChip,
  ItemPhoto,
  OutfitBoard,
  PhotoTile,
  RemovableChip,
  Select,
  type SlotInfo,
  Skeleton,
  SwatchStrip,
  TextField,
  toast,
} from "../../components";
import {
  type ThemePreference,
  useTheme,
  useThemePreference,
} from "../../theme";

// Sample content for looking at the components; it's never shown as anyone's wardrobe.
const SLOTS: SlotInfo[] = [
  { id: "top", role: "core", position: 1 },
  { id: "bottom", role: "core", position: 2 },
  { id: "footwear", role: "core", position: 3 },
  { id: "layer", role: "core", position: 4 },
  { id: "watch", role: "accessory", position: 5 },
];
const FAMILY_HEX = new Map<string, string | null>([
  ["navy", "#1f2a44"],
  ["beige", "#d8c7a8"],
  ["brown", "#6b4a2f"],
  ["olive", "#5b6339"],
]);
const PIECES: BoardPiece[] = [
  {
    slot: "top",
    name: "Sample shirt",
    removed: false,
    item: {
      category_id: "casual_shirt",
      color_primary: "navy",
      color_hex: null,
      photo: null,
    },
  },
  {
    slot: "bottom",
    name: "Sample trousers",
    removed: false,
    item: {
      category_id: "chinos",
      color_primary: "beige",
      color_hex: null,
      photo: null,
    },
  },
  {
    slot: "footwear",
    name: "Sample loafers",
    removed: false,
    item: {
      category_id: "loafers",
      color_primary: "brown",
      color_hex: null,
      photo: null,
    },
  },
  {
    slot: "layer",
    name: "Sample jacket",
    removed: false,
    item: {
      category_id: "casual_jacket",
      color_primary: "olive",
      color_hex: null,
      photo: null,
    },
  },
  { slot: "watch", name: "A deleted watch", removed: true, item: null },
];
const THEMES: { value: ThemePreference; label: string }[] = [
  { value: "system", label: "Like this phone" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

/** Sample controls say so when pressed, so none of them feels broken. */
function sample(what: string) {
  return () => toast(`“${what}” is a sample: it does nothing here`);
}

export function StyleGuide() {
  const { colors, space } = useTheme();
  const insets = useSafeAreaInsets();
  const [preference, setPreference] = useThemePreference();
  const [chips, setChips] = useState({ tops: true, shoes: false });
  const [occasion, setOccasion] = useState<string | null>(null);
  const [boardKey, setBoardKey] = useState(0);
  return (
    <ScrollView
      contentContainerStyle={{
        padding: space[3],
        paddingTop: insets.top + space[3],
        paddingBottom: insets.bottom + space[5],
        gap: space[5],
      }}
    >
      <AppText variant="heading" accessibilityRole="header">
        Style guide
      </AppText>

      <Section title="Theme">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[1] }}>
          {THEMES.map((option) => (
            <FilterChip
              key={option.value}
              label={option.label}
              selected={preference === option.value}
              onPress={() => setPreference(option.value)}
            />
          ))}
        </View>
      </Section>

      <Section title="Colours">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[1] }}>
          {(Object.keys(colors) as (keyof typeof colors)[]).map((name) => (
            <View key={name} style={{ width: 96, gap: 4 }}>
              <View
                style={{
                  height: 40,
                  borderRadius: 8,
                  backgroundColor: colors[name],
                  borderWidth: 1,
                  borderColor: colors.line,
                }}
              />
              <AppText variant="caption">{name}</AppText>
            </View>
          ))}
        </View>
      </Section>

      <Section title="Type">
        <AppText variant="display">Display 40</AppText>
        <AppText variant="heading">Heading 28</AppText>
        <AppText variant="title">Title 20</AppText>
        <AppText variant="label">Label 16</AppText>
        <AppText>
          Body 16. Navy and beige are an easy pair; the loafers haven&apos;t
          been worn in 12 days.
        </AppText>
        <AppText variant="small" color="ink-soft">
          Small 14, secondary
        </AppText>
        <AppText variant="caption">Caption 12</AppText>
      </Section>

      <Section title="Buttons">
        <Button label="Save outfit" onPress={() => toast("Outfit saved")} />
        <Button
          label="Add item"
          icon={<Plus size={20} color={colors["on-ink"]} />}
          onPress={sample("Add item")}
        />
        <Button label="Edit" variant="secondary" onPress={sample("Edit")} />
        <Button
          label="Skip for now"
          variant="quiet"
          onPress={sample("Skip for now")}
        />
        <Button
          label="Delete account"
          variant="destructive"
          onPress={sample("Delete account")}
        />
        <Button label="Saving" loading onPress={sample("Saving")} />
        <Button
          label="Can't press this"
          disabled
          onPress={sample("Can't press this")}
        />
      </Section>

      <Section title="Fields">
        <TextField label="Name" placeholder="Your name" />
        <TextField
          label="Password"
          secureTextEntry
          hint="At least 8 characters"
        />
        <TextField
          label="Email"
          defaultValue="not-an-email"
          error="Enter an email address, like name@example.com."
        />
        <TextField
          label="Can't change"
          defaultValue="Read only"
          editable={false}
        />
        <Select
          label="Occasion"
          value={occasion}
          onChange={setOccasion}
          options={[
            { value: "casual", label: "Casual" },
            { value: "college", label: "College" },
            { value: "work", label: "Work" },
          ]}
        />
      </Section>

      <Section title="Chips">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[1] }}>
          <FilterChip
            label="Tops"
            selected={chips.tops}
            onPress={() => setChips((c) => ({ ...c, tops: !c.tops }))}
          />
          <FilterChip
            label="Shoes"
            selected={chips.shoes}
            onPress={() => setChips((c) => ({ ...c, shoes: !c.shoes }))}
          />
          <FilterChip
            label="Off"
            selected={false}
            disabled
            onPress={sample("Off")}
          />
          <RemovableChip label="Blue" onRemove={sample("Remove Blue")} />
        </View>
      </Section>

      <Section title="Cards and tiles">
        <Card>
          <AppText variant="label">A card</AppText>
          <AppText color="ink-soft">
            White on the paper background, with a hairline edge.
          </AppText>
        </Card>
        <Card highlight>
          <AppText variant="label" color="clay">
            Today&apos;s outfit
          </AppText>
          <AppText>The one tinted block: a clay highlight.</AppText>
        </Card>
        <View style={{ flexDirection: "row", gap: space[2] }}>
          <View style={{ flex: 1 }}>
            <PhotoTile
              name="Sample shirt"
              detail="Navy · Shirt"
              onPress={sample("Sample shirt")}
            >
              <ItemPhoto
                photo={null}
                alt="Sample shirt, navy shirt"
                kind={{ category_id: "casual_shirt" }}
                hex="#1f2a44"
              />
            </PhotoTile>
          </View>
          <View style={{ flex: 1 }}>
            <PhotoTile name="Sample trousers" detail="Beige · Trousers">
              <ItemPhoto
                photo={null}
                alt="Sample trousers, beige trousers"
                kind={{ category_id: "chinos" }}
                hex="#d8c7a8"
              />
            </PhotoTile>
          </View>
        </View>
      </Section>

      <Section title="The outfit board">
        <OutfitBoard
          key={boardKey}
          pieces={PIECES}
          slots={SLOTS}
          familyHex={FAMILY_HEX}
          settle
        />
        <SwatchStrip pieces={PIECES} familyHex={FAMILY_HEX} />
        <AppText variant="label">Smart casual, for college</AppText>
        <AppText color="ink-soft">Navy and beige are an easy pair.</AppText>
        <Button
          label="Settle again"
          variant="secondary"
          onPress={() => setBoardKey((k) => k + 1)}
        />
        <OutfitBoard
          pieces={PIECES}
          slots={SLOTS}
          familyHex={FAMILY_HEX}
          size="small"
        />
      </Section>

      <Section title="Loading, empty and error">
        <Skeleton height={20} width="60%" />
        <Skeleton height={120} rounded="card" />
        <EmptyState
          icon={<Shirt size={32} color={colors["ink-soft"]} />}
          title="Your wardrobe is empty"
          message="Add your first item. A photo and a colour are enough."
          action={<Button label="Add item" onPress={sample("Add item")} />}
        />
        <EmptyState
          icon={<Inbox size={32} color={colors["ink-soft"]} />}
          title="No outfits yet"
          message="Save one from the suggestions."
        />
        <ErrorState
          title="Couldn't load your wardrobe"
          message="Check your connection, then try again."
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={sample("Try again")}
            />
          }
        />
      </Section>
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { space } = useTheme();
  return (
    <View style={{ gap: space[2] }}>
      <AppText variant="title" accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </View>
  );
}
