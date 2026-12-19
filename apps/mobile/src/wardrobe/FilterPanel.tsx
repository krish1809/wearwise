import Check from "lucide-react-native/icons/check";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import { type ReactNode, useState } from "react";
import { Pressable, Switch, View } from "react-native";

import { AppText, FilterChip } from "../components";
import type { ColorFamily, Reference } from "../profile/profile";
import { useTheme } from "../theme";
import { type ListFilter, type WardrobeFilters, withToggled } from "./wardrobe";

type Props = {
  filters: WardrobeFilters;
  reference: Reference;
  onChange: (filters: WardrobeFilters) => void;
};

type ChipGroup = {
  name: ListFilter;
  legend: string;
  options: { id: string; name: string }[];
  open: boolean;
};

/** Every filter, as on the website; on the phone it sits in a bottom sheet. */
export function FilterPanel({ filters, reference, onChange }: Props) {
  const { colors, minTarget, space } = useTheme();
  const toggle = (name: ListFilter, id: string) =>
    onChange(withToggled(filters, name, id));
  const groups: ChipGroup[] = [
    {
      name: "season",
      legend: "Season",
      options: reference.seasons,
      open: false,
    },
    {
      name: "occasion",
      legend: "Occasion",
      options: reference.occasions,
      open: false,
    },
    {
      name: "style",
      legend: "Style",
      options: reference.style_profiles,
      open: false,
    },
    {
      name: "status",
      legend: "Status",
      options: reference.statuses,
      open: false,
    },
  ];

  const chips = (group: ChipGroup) => (
    <Group
      key={group.name}
      legend={group.legend}
      selected={filters[group.name].length}
      defaultOpen={group.open}
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[1] }}>
        {group.options.map((option) => (
          <FilterChip
            key={option.id}
            label={option.name}
            selected={filters[group.name].includes(option.id)}
            onPress={() => toggle(group.name, option.id)}
          />
        ))}
      </View>
    </Group>
  );

  return (
    <View style={{ gap: space[1] }}>
      {chips({
        name: "group",
        legend: "Type",
        options: reference.category_groups,
        open: true,
      })}
      <Group legend="Colour" selected={filters.color.length} defaultOpen>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
          {reference.color_families.map((colour) => (
            <ColourSwatch
              key={colour.id}
              colour={colour}
              selected={filters.color.includes(colour.id)}
              onPress={() => toggle("color", colour.id)}
            />
          ))}
        </View>
      </Group>
      {groups.map(chips)}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: space[2],
          minHeight: minTarget,
          marginTop: space[1],
        }}
      >
        <AppText style={{ flex: 1 }}>Show archived items instead</AppText>
        <Switch
          accessibilityLabel="Show archived items instead"
          value={filters.archived}
          onValueChange={(archived) => onChange({ ...filters, archived })}
          trackColor={{ true: colors.denim, false: colors.line }}
        />
      </View>
    </View>
  );
}

/** A filter group that folds away. A group with a choice made starts open. */
function Group({
  legend,
  selected,
  defaultOpen,
  children,
}: {
  legend: string;
  selected: number;
  defaultOpen: boolean;
  children: ReactNode;
}) {
  const { colors, minTarget, space } = useTheme();
  const [open, setOpen] = useState(defaultOpen || selected > 0);
  return (
    <View
      style={{
        borderBottomWidth: 1,
        borderBottomColor: colors.line,
        paddingBottom: space[2],
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          selected > 0 ? `${legend}, ${selected} chosen` : legend
        }
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          minHeight: minTarget,
        }}
      >
        <AppText variant="smallLabel">
          {legend}
          {selected > 0 && (
            <AppText variant="small" color="ink-soft">
              {`  ${selected}`}
            </AppText>
          )}
        </AppText>
        <ChevronDown
          size={20}
          color={colors["ink-soft"]}
          style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}
        />
      </Pressable>
      {open && <View style={{ paddingTop: space[0] }}>{children}</View>}
    </View>
  );
}

/** A colour filter as a swatch, named for screen readers. */
function ColourSwatch({
  colour,
  selected,
  onPress,
}: {
  colour: ColorFamily;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors, minTarget } = useTheme();
  return (
    <Pressable
      accessibilityRole="togglebutton"
      accessibilityLabel={colour.name}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={{
        width: minTarget,
        height: minTarget,
        borderRadius: minTarget / 2,
        borderWidth: selected ? 3 : 1,
        borderColor: selected ? colors.denim : colors["line-strong"],
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colour.hex ?? colors.tile,
      }}
    >
      {colour.hex === null && <Multicolour />}
      {selected && (
        <Check
          size={20}
          color={isLight(colour.hex) ? colors["on-light"] : colors.white}
        />
      )}
    </Pressable>
  );
}

// The website's multicolour wheel, as four quarters (React Native has no conic gradient).
const QUARTERS = ["#C0282D", "#C9A227", "#2E7D4F", "#1F2A44"];

function Multicolour() {
  return (
    <View
      style={{
        position: "absolute",
        inset: 0,
        flexDirection: "row",
        flexWrap: "wrap",
      }}
    >
      {QUARTERS.map((hex) => (
        <View
          key={hex}
          style={{ width: "50%", height: "50%", backgroundColor: hex }}
        />
      ))}
    </View>
  );
}

function isLight(hex: string | null): boolean {
  if (!hex) return false;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  // Perceived brightness, 0 to 255.
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
}
