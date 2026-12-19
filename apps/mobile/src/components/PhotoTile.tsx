import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

import { useTheme } from "../theme";
import { AppText } from "./AppText";

type Props = {
  name: string;
  /** One short line under the name, such as the colour and category. */
  detail?: string;
  /** Makes the whole tile pressable. */
  onPress?: () => void;
  /** The photo, fitted inside the tile with padding so it never touches the edge. */
  children: ReactNode;
};

/** A garment on the studio backdrop: a 3:4 tile, photo first, then the text. */
export function PhotoTile({ name, detail, onPress, children }: Props) {
  const { colors, radius, space } = useTheme();
  const body = (pressed: boolean) => (
    <>
      <View
        style={{
          aspectRatio: 3 / 4,
          borderRadius: radius.card,
          backgroundColor: pressed ? colors.line : colors.tile,
          padding: space[3],
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        {children}
      </View>
      <View style={{ marginTop: space[1] }}>
        <AppText variant="smallLabel" numberOfLines={1}>
          {name}
        </AppText>
        {detail && (
          <AppText variant="small" color="ink-soft" numberOfLines={1}>
            {detail}
          </AppText>
        )}
      </View>
    </>
  );
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={detail ? `${name}, ${detail}` : name}
      >
        {({ pressed }) => body(pressed)}
      </Pressable>
    );
  }
  return <View>{body(false)}</View>;
}
