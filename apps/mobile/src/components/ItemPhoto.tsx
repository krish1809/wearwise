import { garmentDrawing, type GarmentKind } from "@wearwise/tokens/garments";
import { Image } from "expo-image";
import { View } from "react-native";

import { useTheme } from "../theme";
import { GarmentDrawing } from "./GarmentDrawing";

/** A photo to load, with any headers it needs (a private photo carries the sign-in). */
export type PhotoSource = { uri: string; headers?: Record<string, string> };

type Props = {
  photo: PhotoSource | null | undefined;
  /** Built from the item's name, colour, and category. */
  alt: string;
  /** Its category and slot (the item itself will do): which garment to draw without a photo. */
  kind: GarmentKind | null | undefined;
  /** The colour it's drawn in. */
  hex: string | null | undefined;
};

export function ItemPhoto({ photo, alt, kind, hex }: Props) {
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
  const drawing = garmentDrawing(kind);
  if (drawing) {
    return (
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${alt}, no photo`}
        style={{ width: "100%", height: "100%" }}
      >
        <GarmentDrawing drawing={drawing} hex={hex} />
      </View>
    );
  }
  // A kind with no drawing, such as an accessory someone named themselves: a block of colour.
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
