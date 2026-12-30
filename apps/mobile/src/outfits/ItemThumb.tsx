import { View } from "react-native";

import { usePhotoSource } from "../api/photos";
import { ItemPhoto, type PhotoSource } from "../components";
import { useTheme } from "../theme";

/** What the studio and remix need to know about an item. */
export type ChosenItem = {
  id: string;
  display_name: string;
  category_id: string;
  slot: string;
  color_primary: string;
  color_hex: string | null;
  photo: { id: string } | null;
};

type Props = {
  item: ChosenItem | null;
  familyHex: Map<string, string | null>;
  size: number;
};

/** An item's small square picture, always beside its name, so it isn't read out itself. */
export function ItemThumb({ item, familyHex, size }: Props) {
  const { colors, radius, space } = useTheme();
  const hex = item && (item.color_hex ?? familyHex.get(item.color_primary));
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
      {item?.photo ? (
        <Photo photoId={item.photo.id} alt={item.display_name} hex={hex} />
      ) : (
        item && (
          <ItemPhoto
            photo={null}
            alt={item.display_name}
            kind={item}
            hex={hex}
          />
        )
      )}
    </View>
  );
}

function Photo({
  photoId,
  alt,
  hex,
}: {
  photoId: string;
  alt: string;
  hex: string | null | undefined;
}) {
  const source = usePhotoSource(photoId, "thumb");
  return (
    <ItemPhoto photo={source as PhotoSource} alt={alt} kind={null} hex={hex} />
  );
}
