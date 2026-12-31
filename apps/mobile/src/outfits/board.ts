import { useSyncExternalStore } from "react";

import { photoSource } from "../api/photos";
import { currentAccessToken, onAccessToken } from "../auth/session";
import type { BoardPiece, PhotoSource, SlotInfo } from "../components";
import type { Reference } from "../profile/profile";

type Piece = {
  slot: string;
  /** A saved outfit keeps a deleted item's name, with no item. */
  name?: string;
  removed?: boolean;
  item: {
    display_name: string;
    category_id: string;
    color_primary: string;
    color_hex: string | null;
    photo: { id: string } | null;
  } | null;
};

/** The API's pieces as the board draws them; it renders again when the sign-in is renewed. */
export function useBoardPieces(pieces: Piece[]): BoardPiece[] {
  const token = useSyncExternalStore(onAccessToken, currentAccessToken);
  return pieces.map(({ slot, name, removed = false, item }) => ({
    slot,
    name: name ?? item?.display_name ?? "",
    removed,
    item: item && {
      category_id: item.category_id,
      color_primary: item.color_primary,
      color_hex: item.color_hex,
      // expo-image's source, with its cache key; the board only reads uri and headers.
      photo: item.photo
        ? (photoSource(item.photo.id, "thumb", token) as PhotoSource)
        : null,
    },
  }));
}

/** What the board needs from the reference lists: the slots in order, and each colour's hex. */
export function boardReference(reference: Reference): {
  slots: SlotInfo[];
  familyHex: Map<string, string | null>;
} {
  return {
    slots: reference.slots.map((slot, position) => ({ ...slot, position })),
    familyHex: new Map(reference.color_families.map((c) => [c.id, c.hex])),
  };
}
