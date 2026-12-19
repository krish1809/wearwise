import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { useTheme } from "../theme";
import { AppText } from "./AppText";

export type ButtonVariant = "primary" | "secondary" | "quiet" | "destructive";

type Props = {
  /** Says what happens: "Add item", "Save outfit". */
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  /** Shows a spinner and ignores presses while the action runs. */
  loading?: boolean;
  disabled?: boolean;
  /** A Lucide icon, drawn before the label. */
  icon?: ReactNode;
  /** Read out instead of the label when the label alone is ambiguous: "Edit Uniqlo". */
  accessibilityLabel?: string;
  testID?: string;
};

/** Denim for the main action (D67); destructive is the verdict red, for deleting. */
export function Button({
  label,
  onPress,
  variant = "primary",
  loading = false,
  disabled = false,
  icon,
  accessibilityLabel,
  testID,
}: Props) {
  const { colors, radius, minTarget, space } = useTheme();
  const fill: Record<
    ButtonVariant,
    { bg: string; pressed: string; text: "on-ink" | "ink"; border?: string }
  > = {
    primary: { bg: colors.denim, pressed: colors.ink, text: "on-ink" },
    secondary: {
      bg: colors.surface,
      pressed: colors.tile,
      text: "ink",
      border: colors.line,
    },
    quiet: { bg: "transparent", pressed: colors.tile, text: "ink" },
    destructive: { bg: colors.skip, pressed: colors.ink, text: "on-ink" },
  };
  const look = fill[variant];
  const inactive = disabled || loading;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: minTarget,
          borderRadius: radius.control,
          paddingHorizontal: space[3],
          gap: space[1],
          backgroundColor: pressed ? look.pressed : look.bg,
          borderColor: look.border ?? "transparent",
          // Faded only when it can't be pressed at all; a loading button keeps its colour.
          opacity: disabled && !loading ? 0.5 : 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator
          color={colors[look.text]}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      ) : (
        icon && (
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {icon}
          </View>
        )
      )}
      <AppText variant="label" color={look.text}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
  },
});
