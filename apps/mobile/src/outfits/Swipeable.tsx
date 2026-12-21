import * as Haptics from "expo-haptics";
import ThumbsDown from "lucide-react-native/icons/thumbs-down";
import ThumbsUp from "lucide-react-native/icons/thumbs-up";
import { type ReactNode, useRef, useState } from "react";
import { View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { AppText } from "../components";
import { useTheme } from "../theme";

// A swipe starts after 24 points, and the gesture library counts from zero again there. It rates
// at 96 points in all, and has to go more sideways than up or down (as the website).
const STARTS = 24;
const COMMIT = 96 - STARTS;
const SIDEWAYS = 1.5;
const LABEL_FROM = 24;

type Side = "like" | "dislike";

/** Which rating a finished swipe gives, or null when it was too short or mostly up and down. */
export function swipeSide(dx: number, dy: number): Side | null {
  if (Math.abs(dx) < COMMIT || Math.abs(dx) < Math.abs(dy) * SIDEWAYS)
    return null;
  return dx > 0 ? "like" : "dislike";
}

type Props = {
  onLike: () => void;
  onDislike: () => void;
  children: ReactNode;
  /** Off while a rating is on its way, as the buttons are. */
  enabled: boolean;
  testID?: string;
};

/**
 * Swipe right to like, left to dislike; the buttons below do the same. Scrolling up and down is
 * left alone. The board follows the finger, with a light tap when letting go would count. With
 * reduced motion nothing moves, and only the label shows which way it will go.
 */
export function Swipeable({
  onLike,
  onDislike,
  children,
  enabled,
  testID,
}: Props) {
  const { colors, radius, space } = useTheme();
  const still = useReducedMotion();
  const x = useSharedValue(0);
  const [hint, setHint] = useState<{ side: Side; sure: boolean } | null>(null);
  const sure = useRef(false);

  const pan = usePanGesture({
    testID,
    enabled,
    runOnJS: true,
    activeOffsetX: [-STARTS, STARTS],
    failOffsetY: [-16, 16],
    onUpdate: ({ translationX: dx, translationY: dy }) => {
      if (!still) x.set(dx);
      const counts = swipeSide(dx, dy) !== null;
      if (counts && !sure.current)
        void Haptics.selectionAsync().catch(() => undefined);
      sure.current = counts;
      setHint(
        Math.abs(dx) < LABEL_FROM
          ? null
          : { side: dx > 0 ? "like" : "dislike", sure: counts },
      );
    },
    onDeactivate: ({ translationX, translationY, canceled }) => {
      if (canceled) return;
      const side = swipeSide(translationX, translationY);
      if (side === "like") onLike();
      else if (side === "dislike") onDislike();
    },
    onFinalize: () => {
      x.set(withTiming(0, { duration: 180 }));
      sure.current = false;
      setHint(null);
    },
  });

  const follow = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { rotate: `${x.get() / 40}deg` }],
  }));
  const Icon = hint?.side === "like" ? ThumbsUp : ThumbsDown;
  const tone = hint?.side === "like" ? "buy" : "skip";

  return (
    <View>
      <GestureDetector gesture={pan}>
        <Animated.View style={follow}>{children}</Animated.View>
      </GestureDetector>
      {hint && (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            position: "absolute",
            top: space[3],
            [hint.side === "like" ? "left" : "right"]: space[3],
            flexDirection: "row",
            alignItems: "center",
            gap: space[1],
            paddingHorizontal: space[2],
            paddingVertical: space[1],
            borderRadius: radius.chip,
            borderWidth: 1,
            borderColor: colors.line,
            backgroundColor: colors.surface,
            opacity: hint.sure ? 1 : 0.6,
          }}
        >
          <Icon size={20} color={colors[tone]} />
          <AppText variant="label" color={tone}>
            {hint.side === "like" ? "Like" : "Dislike"}
          </AppText>
        </View>
      )}
    </View>
  );
}
