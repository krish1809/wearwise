import type { ReactNode } from "react";
import { View } from "react-native";

import { useTheme } from "../theme";
import { AppText } from "./AppText";

type Props = {
  /** A Lucide icon. */
  icon?: ReactNode;
  title: string;
  /** Tells the person what to do next. */
  message: string;
  action?: ReactNode;
};

export function EmptyState({ icon, title, message, action }: Props) {
  const { colors, radius, space } = useTheme();
  return (
    <View
      style={{
        alignItems: "center",
        gap: space[2],
        backgroundColor: colors.surface,
        borderRadius: radius.card,
        paddingHorizontal: space[4],
        paddingVertical: space[6],
      }}
    >
      {icon && (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {icon}
        </View>
      )}
      <AppText
        variant="title"
        accessibilityRole="header"
        style={{ textAlign: "center" }}
      >
        {title}
      </AppText>
      <AppText color="ink-soft" style={{ textAlign: "center" }}>
        {message}
      </AppText>
      {action && <View style={{ marginTop: space[1] }}>{action}</View>}
    </View>
  );
}
