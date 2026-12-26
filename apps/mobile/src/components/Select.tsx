import Check from "lucide-react-native/icons/check";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import { useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, View } from "react-native";

import { useTheme } from "../theme";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { SheetContent } from "./SheetContent";

export type SelectOption = { value: string; label: string };

type Props = {
  label: string;
  options: SelectOption[];
  value: string | null;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  /** Read out instead of the label when several share it: "Occasion for Today". */
  accessibilityLabel?: string;
  /** While a change is being saved. */
  disabled?: boolean;
};

/** A labelled box that opens the choices in the system's sheet; one tap picks and closes it. */
export function Select({
  label,
  options,
  value,
  onChange,
  placeholder = "Choose",
  error,
  accessibilityLabel = label,
  disabled = false,
}: Props) {
  const { colors, radius, minTarget, space } = useTheme();
  const [open, setOpen] = useState(false);
  const chosen = options.find((option) => option.value === value);
  return (
    <View style={{ gap: space[0] }}>
      <AppText variant="smallLabel">{label}</AppText>
      <Pressable
        onPress={() => setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        accessibilityLabel={`${accessibilityLabel}: ${chosen?.label ?? "not chosen"}`}
        accessibilityHint={error}
        style={({ pressed }) => [
          styles.box,
          {
            minHeight: minTarget,
            borderRadius: radius.control,
            paddingHorizontal: space[2],
            borderColor: error ? colors.skip : colors["line-strong"],
            borderWidth: error ? 2 : 1,
            backgroundColor: pressed ? colors.tile : colors.surface,
            opacity: disabled ? 0.6 : 1,
          },
        ]}
      >
        <AppText color={chosen ? "ink" : "ink-soft"}>
          {chosen?.label ?? placeholder}
        </AppText>
        <ChevronDown size={20} color={colors["ink-soft"]} />
      </Pressable>
      {error && (
        <AppText variant="small" color="skip">
          {error}
        </AppText>
      )}
      <Modal
        visible={open}
        animationType="slide"
        // iOS shows its own card-style sheet; Android slides a full screen up.
        presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
        onRequestClose={() => setOpen(false)}
      >
        <SheetContent
          title={label}
          actions={
            <Button
              label="Close"
              variant="secondary"
              onPress={() => setOpen(false)}
            />
          }
        >
          <View accessibilityRole="radiogroup">
            {options.map((option) => {
              const selected = option.value === value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  style={({ pressed }) => [
                    styles.row,
                    {
                      minHeight: minTarget,
                      paddingHorizontal: space[1],
                      borderRadius: radius.control,
                      backgroundColor: pressed ? colors.tile : "transparent",
                    },
                  ]}
                >
                  <AppText
                    color={selected ? "denim" : "ink"}
                    variant={selected ? "label" : "body"}
                  >
                    {option.label}
                  </AppText>
                  {selected && <Check size={20} color={colors.denim} />}
                </Pressable>
              );
            })}
          </View>
        </SheetContent>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
});
