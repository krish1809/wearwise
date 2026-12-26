import { Pressable, ScrollView } from "react-native";

import { useTheme } from "../theme";
import { AppText } from "./AppText";

type Props<Value extends string> = {
  /** Read out for the row: "Settings sections". */
  label: string;
  tabs: readonly { value: Value; label: string }[];
  value: Value;
  onChange: (value: Value) => void;
};

/** The sections of a page as a row of tabs, which scrolls sideways when they don't fit. */
export function SectionTabs<Value extends string>({
  label,
  tabs,
  value,
  onChange,
}: Props<Value>) {
  const { colors, minTarget, space } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      accessibilityLabel={label}
      contentContainerStyle={{ gap: space[1] }}
    >
      {tabs.map((tab) => {
        const selected = tab.value === value;
        return (
          <Pressable
            key={tab.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(tab.value)}
            style={{
              minHeight: minTarget,
              justifyContent: "center",
              paddingHorizontal: space[2],
              borderBottomWidth: 2,
              borderBottomColor: selected ? colors.denim : "transparent",
            }}
          >
            <AppText variant="label" color={selected ? "ink" : "ink-soft"}>
              {tab.label}
            </AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
