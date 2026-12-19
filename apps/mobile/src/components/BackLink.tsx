import ChevronLeft from "lucide-react-native/icons/chevron-left";
import { Pressable } from "react-native";

import { useTheme } from "../theme";
import { AppText } from "./AppText";

type Props = {
  /** Where it goes, shown after the arrow: "Wardrobe". */
  label: string;
  /** Read out in full: "Back to your wardrobe". */
  accessibilityLabel: string;
  onPress: () => void;
};

/** The way back at the top of a screen, as the website's back links. */
export function BackLink({ label, accessibilityLabel, onPress }: Props) {
  const { colors, minTarget, space } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        minHeight: minTarget,
        marginLeft: -space[1],
      }}
    >
      <ChevronLeft size={24} color={colors["ink-soft"]} />
      <AppText variant="label" color="ink-soft">
        {label}
      </AppText>
    </Pressable>
  );
}
