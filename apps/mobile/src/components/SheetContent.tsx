import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "../theme";
import { AppText } from "./AppText";

type Props = {
  title: string;
  children: ReactNode;
  /** Buttons pinned under the content, clear of the home indicator. */
  actions?: ReactNode;
};

/**
 * What goes inside a sheet: a title, content that scrolls, and actions at the bottom. The sheet
 * itself is the system's own (a form sheet route, or a page-sheet modal).
 */
export function SheetContent({ title, children, actions }: Props) {
  const { colors, space } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppText
        variant="title"
        accessibilityRole="header"
        style={{
          paddingHorizontal: space[3],
          paddingTop: space[4],
          paddingBottom: space[2],
        }}
      >
        {title}
      </AppText>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: space[3],
          paddingBottom: space[3],
          gap: space[2],
        }}
      >
        {children}
      </ScrollView>
      {actions && (
        <View
          style={{
            paddingHorizontal: space[3],
            paddingTop: space[2],
            paddingBottom: Math.max(insets.bottom, space[3]),
            gap: space[1],
            borderTopWidth: 1,
            borderTopColor: colors.line,
          }}
        >
          {actions}
        </View>
      )}
    </View>
  );
}
