import Check from "lucide-react-native/icons/check";
import X from "lucide-react-native/icons/x";
import { Pressable, StyleSheet, View } from "react-native";

import { useTheme } from "../theme";
import { AppText } from "./AppText";

type FilterChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  /** A colour's own hex, shown as a small dot before the label (colour choices). */
  swatch?: string | null;
};

/** A filter that toggles. Selected is denim with a tick, so colour isn't the only signal. */
export function FilterChip({
  label,
  selected,
  onPress,
  disabled = false,
  swatch,
}: FilterChipProps) {
  const { colors, radius, space } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="togglebutton"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      // 36 tall, with a 44-point touch area.
      hitSlop={4}
      style={({ pressed }) => [
        styles.chip,
        {
          borderRadius: radius.chip,
          paddingHorizontal: space[3],
          gap: space[0],
          borderColor: selected ? colors.denim : colors.line,
          backgroundColor: pressed ? colors.tile : colors.surface,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      {selected && <Check size={16} color={colors.denim} />}
      {swatch && (
        <View
          style={{
            width: 14,
            height: 14,
            borderRadius: 7,
            backgroundColor: swatch,
            borderWidth: 1,
            borderColor: colors["line-strong"],
          }}
        />
      )}
      <AppText variant="smallLabel" color={selected ? "denim" : "ink"}>
        {label}
      </AppText>
    </Pressable>
  );
}

type RemovableChipProps = { label: string; onRemove: () => void };

/** An active filter above results; its button removes it. */
export function RemovableChip({ label, onRemove }: RemovableChipProps) {
  const { colors, radius, space, minTarget } = useTheme();
  return (
    <View
      style={[
        styles.chip,
        {
          borderRadius: radius.chip,
          paddingLeft: space[3],
          backgroundColor: colors.tile,
          borderColor: colors.tile,
        },
      ]}
    >
      <AppText variant="smallLabel">{label}</AppText>
      <Pressable
        onPress={onRemove}
        accessibilityRole="button"
        accessibilityLabel={`Remove ${label}`}
        hitSlop={4}
        style={({ pressed }) => [
          styles.remove,
          {
            minWidth: minTarget - 8,
            borderRadius: radius.chip,
            backgroundColor: pressed ? colors.line : "transparent",
          },
        ]}
      >
        <X size={16} color={colors["ink-soft"]} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    height: 36,
    borderWidth: 1,
  },
  remove: { height: 36, alignItems: "center", justifyContent: "center" },
});
