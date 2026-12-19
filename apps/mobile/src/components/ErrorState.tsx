import CircleAlert from "lucide-react-native/icons/circle-alert";
import type { ReactNode } from "react";
import { View } from "react-native";

import { useTheme } from "../theme";
import { AppText } from "./AppText";

type Props = {
  title: string;
  /** Says what went wrong and what to do about it. */
  message: string;
  /** Usually a "Try again" button. */
  action?: ReactNode;
};

export function ErrorState({ title, message, action }: Props) {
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
      {/* Read out as one alert; the action stays a button of its own. */}
      <View
        accessible
        accessibilityRole="alert"
        accessibilityLabel={`${title}. ${message}`}
        style={{ alignItems: "center", gap: space[2] }}
      >
        <CircleAlert size={32} color={colors.skip} />
        <AppText variant="title" style={{ textAlign: "center" }}>
          {title}
        </AppText>
        <AppText color="ink-soft" style={{ textAlign: "center" }}>
          {message}
        </AppText>
      </View>
      {action && <View style={{ marginTop: space[1] }}>{action}</View>}
    </View>
  );
}
