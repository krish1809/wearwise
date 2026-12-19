import type { ReactNode } from "react";
import { View, type ViewProps } from "react-native";

import { useTheme } from "../theme";

type Props = ViewProps & {
  children: ReactNode;
  /** The one tinted block: a clay highlight, such as today's outfit (D67). */
  highlight?: boolean;
};

/** A white card on the paper background; depth from colour, not shadow. */
export function Card({ children, highlight = false, style, ...props }: Props) {
  const { colors, radius, space } = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: highlight ? colors["clay-tint"] : colors.surface,
          borderRadius: radius.card,
          borderWidth: 1,
          borderColor: highlight ? colors["clay-tint"] : colors.line,
          padding: space[3],
          gap: space[1],
        },
        style,
      ]}
      {...props}
    >
      {children}
    </View>
  );
}
