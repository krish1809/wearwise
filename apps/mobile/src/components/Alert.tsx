import CircleAlert from "lucide-react-native/icons/circle-alert";
import Info from "lucide-react-native/icons/info";
import { View } from "react-native";

import { useTheme } from "../theme";
import { AppText } from "./AppText";

type Props = {
  tone?: "info" | "error";
  children: string;
};

/**
 * A message about the whole form or screen, like the website's. The icon carries the tone, so
 * colour isn't the only signal, and screen readers announce it when it appears.
 */
export function Alert({ tone = "info", children }: Props) {
  const { colors, radius, space } = useTheme();
  const Icon = tone === "error" ? CircleAlert : Info;
  return (
    <View
      accessible
      accessibilityRole={tone === "error" ? "alert" : "text"}
      accessibilityLiveRegion={tone === "error" ? "assertive" : "polite"}
      accessibilityLabel={children}
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        gap: space[2],
        backgroundColor: colors.surface,
        borderRadius: radius.card,
        padding: space[3],
      }}
    >
      <Icon
        size={20}
        color={tone === "error" ? colors.skip : colors.denim}
        style={{ marginTop: 1 }}
      />
      <AppText variant="small" style={{ flex: 1 }}>
        {children}
      </AppText>
    </View>
  );
}
