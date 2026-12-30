import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

import { AppText, ItemPhoto } from "../components";
import { ItemThumb } from "../outfits/ItemThumb";
import { useTheme } from "../theme";

/** What a row's picture is made from: a photo, a shop's own picture, or a drawing. */
export type Pictured = {
  photo?: { id: string } | null;
  image_url?: string | null;
  category_id?: string;
  slot?: string;
  color_primary: string;
  color_hex?: string | null;
};

/** A small picture beside a name, so it isn't read out itself. */
export function Picture({
  piece,
  name,
  familyHex,
  size,
}: {
  piece: Pictured;
  name: string;
  familyHex: Map<string, string | null>;
  size: number;
}) {
  const { colors, radius, space } = useTheme();
  if (!piece.photo && piece.image_url) {
    return (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          width: size,
          height: size,
          padding: space[0],
          alignItems: "center",
          justifyContent: "center",
          borderRadius: radius.control,
          backgroundColor: colors.tile,
        }}
      >
        {/* The shop's own picture, from its address; nothing is copied. */}
        <ItemPhoto
          photo={{ uri: piece.image_url }}
          alt={name}
          kind={null}
          hex={null}
        />
      </View>
    );
  }
  return (
    <ItemThumb
      size={size}
      familyHex={familyHex}
      item={{
        id: "",
        category_id: piece.category_id ?? "",
        slot: piece.slot ?? "",
        display_name: name,
        color_primary: piece.color_primary,
        color_hex: piece.color_hex ?? null,
        photo: piece.photo ?? null,
      }}
    />
  );
}

type Props = {
  name: string;
  piece: Pictured;
  familyHex: Map<string, string | null>;
  /** Read out for the whole row; the name alone when left out. */
  label?: string;
  onPress: () => void;
  /** Under the name. */
  children?: ReactNode;
};

/** A thing on the list, or one the person owns, as a row that opens it. */
export function PieceRow({
  name,
  piece,
  familyHex,
  label = name,
  onPress,
  children,
}: Props) {
  const { colors, radius, space } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: space[2],
        padding: space[1],
        borderRadius: radius.card,
        backgroundColor: pressed ? colors.tile : colors.surface,
      })}
    >
      <Picture piece={piece} name={name} familyHex={familyHex} size={56} />
      <View style={{ flex: 1, gap: space[0] }}>
        <AppText variant="label" numberOfLines={2}>
          {name}
        </AppText>
        {children}
      </View>
    </Pressable>
  );
}
