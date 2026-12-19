import { Pressable, View } from "react-native";

import { useTheme } from "../theme";
import { AppText } from "./AppText";

export type RadioOption = { value: string; label: string };

type Props = {
  /** Read out with the choices, so each one says what it answers. */
  label: string;
  options: readonly RadioOption[];
  value: string | null;
  onChange: (value: string) => void;
  /** Side by side when the labels are short, like "Centimetres" and "Inches". */
  row?: boolean;
};

/** Choose one. Each row is a 44-point target, and the chosen one has a filled dot. */
export function RadioGroup({ label, options, value, onChange, row }: Props) {
  const { colors, minTarget, space } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{
        flexDirection: row ? "row" : "column",
        flexWrap: "wrap",
        columnGap: space[4],
      }}
    >
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked }}
            onPress={() => onChange(option.value)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: space[2],
              minHeight: minTarget,
            }}
          >
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                borderWidth: 2,
                borderColor: checked ? colors.denim : colors["line-strong"],
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {checked && (
                <View
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 5,
                    backgroundColor: colors.denim,
                  }}
                />
              )}
            </View>
            <AppText>{option.label}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
