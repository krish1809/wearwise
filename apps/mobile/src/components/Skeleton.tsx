import { useEffect } from "react";
import type { DimensionValue } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { useTheme } from "../theme";

type Props = {
  width?: DimensionValue;
  height: number;
  rounded?: "card" | "control" | "chip";
};

/** A placeholder while something loads. It pulses gently, or holds still with reduced motion. */
export function Skeleton({
  width = "100%",
  height,
  rounded = "control",
}: Props) {
  const { colors, radius } = useTheme();
  const reduced = useReducedMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (!reduced)
      opacity.value = withRepeat(withTiming(0.5, { duration: 900 }), -1, true);
  }, [reduced, opacity]);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          width,
          height,
          borderRadius: radius[rounded],
          backgroundColor: colors.tile,
        },
        pulse,
      ]}
    />
  );
}
