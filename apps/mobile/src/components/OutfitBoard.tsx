import { View } from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  ReduceMotion,
} from "react-native-reanimated";

import { useTheme } from "../theme";
import { AppText } from "./AppText";
import { ItemPhoto, type PhotoSource } from "./ItemPhoto";

/** One piece on the board: an item, or a deleted item's name. */
export type BoardPiece = {
  slot: string;
  name: string;
  removed: boolean;
  item: {
    category_id: string;
    color_primary: string;
    color_hex: string | null;
    photo: PhotoSource | null;
  } | null;
};

export type SlotInfo = { id: string; role: string; position: number };

type Props = {
  pieces: BoardPiece[];
  /** Slot roles and order, from the reference data. */
  slots: SlotInfo[];
  /** Colour family id to its hex, for pieces without a photo or a measured colour. */
  familyHex: Map<string, string | null>;
  size?: "large" | "small";
  /** A new suggestion: the pieces settle into place one after another. */
  settle?: boolean;
};

// The design lays the layer beside the top, with the accessories.
const BESIDE = new Set(["layer"]);

function pieceHex(
  piece: BoardPiece,
  familyHex: Map<string, string | null>,
): string | null {
  return piece.item
    ? (piece.item.color_hex ?? familyHex.get(piece.item.color_primary) ?? null)
    : null;
}

/**
 * The outfit as a flat lay, as on the website: core pieces down the left (top or one-piece,
 * bottom, footwear), the layer and accessories down the right, on one backdrop. Positions follow
 * the slot, so every outfit reads the same way at a glance.
 */
export function OutfitBoard({
  pieces,
  slots,
  familyHex,
  size = "large",
  settle = false,
}: Props) {
  const { colors, radius, space } = useTheme();
  const info = new Map(slots.map((slot) => [slot.id, slot]));
  const ordered = [...pieces].sort(
    (a, b) =>
      (info.get(a.slot)?.position ?? 99) - (info.get(b.slot)?.position ?? 99),
  );
  const main = ordered.filter(
    (p) => info.get(p.slot)?.role === "core" && !BESIDE.has(p.slot),
  );
  const side = ordered.filter((p) => !main.includes(p));
  const large = size === "large";
  // Main pieces settle first, then the layer and accessories, about 40 ms apart.
  const all = [...main, ...side];

  const laid = (piece: BoardPiece, isMain: boolean) => (
    <Laid
      key={piece.slot}
      piece={piece}
      hex={pieceHex(piece, familyHex)}
      large={large}
      main={isMain}
      delay={settle ? all.indexOf(piece) * 40 : null}
    />
  );
  return (
    <View
      testID="outfit-board"
      style={{
        flexDirection: "row",
        gap: space[2],
        backgroundColor: colors.tile,
        borderRadius: radius.card,
        padding: large ? space[3] : space[2],
      }}
    >
      <View accessibilityLabel="Main pieces" style={{ flex: 3, gap: space[2] }}>
        {main.map((piece) => laid(piece, true))}
      </View>
      <View
        accessibilityLabel="Layer and accessories"
        style={{ flex: 2, gap: space[2] }}
      >
        {side.map((piece) => laid(piece, false))}
      </View>
    </View>
  );
}

function Laid({
  piece,
  hex,
  large,
  main,
  delay,
}: {
  piece: BoardPiece;
  hex: string | null;
  large: boolean;
  main: boolean;
  delay: number | null;
}) {
  const { colors, radius, space } = useTheme();
  // The app's one untriggered animation; skipped when the phone asks for reduced motion.
  const entering =
    delay === null
      ? undefined
      : FadeInDown.delay(delay)
          .duration(260)
          .withInitialValues({ opacity: 0, transform: [{ translateY: 6 }] })
          .easing(Easing.bezierFn(0.2, 0.8, 0.2, 1))
          .reduceMotion(ReduceMotion.System);
  return (
    <Animated.View entering={entering}>
      <View
        style={{
          aspectRatio: main ? 4 / 3 : 1,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: radius.control,
          ...(piece.removed
            ? {
                borderWidth: 2,
                borderStyle: "dashed",
                borderColor: colors["line-strong"],
              }
            : null),
        }}
      >
        {piece.removed ? (
          <AppText
            variant="small"
            color="ink-soft"
            style={{ textAlign: "center", paddingHorizontal: space[1] }}
          >
            Removed
          </AppText>
        ) : (
          <ItemPhoto
            photo={piece.item?.photo}
            alt={piece.name}
            kind={{ category_id: piece.item?.category_id, slot: piece.slot }}
            hex={hex}
          />
        )}
      </View>
      {large && (
        <AppText
          variant="small"
          color={piece.removed ? "ink-soft" : "ink"}
          numberOfLines={1}
          style={[
            { marginTop: space[0] },
            piece.removed && { textDecorationLine: "line-through" },
          ]}
        >
          {piece.name}
        </AppText>
      )}
    </Animated.View>
  );
}

/** Small squares of the outfit's actual colours, under the board. */
export function SwatchStrip({
  pieces,
  familyHex,
}: {
  pieces: BoardPiece[];
  familyHex: Map<string, string | null>;
}) {
  const { colors, space } = useTheme();
  const hexes = pieces
    .map((piece) => pieceHex(piece, familyHex))
    .filter((hex): hex is string => hex !== null);
  if (hexes.length === 0) return null;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ flexDirection: "row", flexWrap: "wrap", gap: space[0] }}
    >
      {hexes.map((hex, index) => (
        <View
          key={`${hex}-${index}`}
          style={{
            width: 14,
            height: 14,
            borderRadius: 3,
            backgroundColor: hex,
            borderWidth: 1,
            borderColor: colors["line-strong"],
          }}
        />
      ))}
    </View>
  );
}
