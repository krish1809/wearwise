import { useSyncExternalStore } from "react";

import { photoSource } from "../api/photos";
import { currentAccessToken, onAccessToken } from "../auth/session";
import type { BoardPiece, PhotoSource, SlotInfo } from "../components";
import type { Reference } from "../profile/profile";

type Piece = {
  slot: string;
  item: {
    display_name: string;
    color_primary: string;
    color_hex: string | null;
    photo: { id: string } | null;
  };
};

/** The API's pieces as the board draws them; it renders again when the sign-in is renewed. */
export function useBoardPieces(pieces: Piece[]): BoardPiece[] {
  const token = useSyncExternalStore(onAccessToken, currentAccessToken);
  return pieces.map((piece) => ({
    slot: piece.slot,
    name: piece.item.display_name,
    removed: false,
    item: {
      color_primary: piece.item.color_primary,
      color_hex: piece.item.color_hex,
      // expo-image's source, with its cache key; the board only reads uri and headers.
      photo: piece.item.photo
        ? (photoSource(piece.item.photo.id, "thumb", token) as PhotoSource)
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
