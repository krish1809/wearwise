import { Image } from "expo-image";
import { View } from "react-native";

import { useTheme } from "../theme";

/** A photo to load, with any headers it needs (a private photo carries the sign-in). */
export type PhotoSource = { uri: string; headers?: Record<string, string> };

type Props = {
  photo: PhotoSource | null | undefined;
  /** Built from the item's name, colour, and category. */
  alt: string;
  /** Shown as a plain colour block when there's no photo, so a grid still reads by colour. */
  hex: string | null | undefined;
};

export function ItemPhoto({ photo, alt, hex }: Props) {
  const { colors, radius } = useTheme();
  if (photo) {
    return (
      <Image
        source={photo}
        accessibilityLabel={alt}
        accessible
        contentFit="contain"
        cachePolicy="memory-disk"
        transition={120}
        style={{ width: "100%", height: "100%" }}
      />
    );
  }
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${alt}, no photo`}
      style={{
        width: "60%",
        aspectRatio: 1,
        borderRadius: radius.card,
        backgroundColor: hex ?? colors.line,
        borderWidth: 1,
        borderColor: colors["line-strong"],
      }}
    />
  );
}
