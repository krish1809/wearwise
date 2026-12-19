import type { ColorName } from "@wearwise/tokens";
import { Text, type TextProps, type TextStyle } from "react-native";

import { textSize, useTheme } from "../theme";

/**
 * The type roles from docs/DESIGN_SYSTEM.md. Display sizes use Bricolage Grotesque; everything
 * else Instrument Sans. Text grows with the phone's font size setting.
 */
export type TextVariant =
  | "display"
  | "heading"
  | "title"
  | "body"
  | "label"
  | "small"
  | "smallLabel"
  | "caption";

type Props = TextProps & {
  variant?: TextVariant;
  color?: ColorName;
};

export function AppText({
  variant = "body",
  color = "ink",
  style,
  ...props
}: Props) {
  const theme = useTheme();
  const base: TextStyle = { color: theme.colors[color] };
  const role: Record<TextVariant, TextStyle> = {
    display: {
      ...textSize("2xl"),
      fontFamily: theme.fonts.display,
      letterSpacing: -0.6,
    },
    heading: {
      ...textSize("xl"),
      fontFamily: theme.fonts.display,
      letterSpacing: -0.4,
    },
    title: {
      ...textSize("lg"),
      fontFamily: theme.fonts.display,
      letterSpacing: -0.2,
    },
    body: { ...textSize("base"), fontFamily: theme.fonts.text },
    label: { ...textSize("base"), fontFamily: theme.fonts.textMedium },
    small: { ...textSize("sm"), fontFamily: theme.fonts.text },
    smallLabel: { ...textSize("sm"), fontFamily: theme.fonts.textMedium },
    caption: { ...textSize("xs"), fontFamily: theme.fonts.text },
  };
  return <Text style={[base, role[variant], style]} {...props} />;
}
