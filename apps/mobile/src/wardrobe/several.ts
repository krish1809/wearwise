import type { ImagePickerAsset } from "expo-image-picker";
import { useEffect, useRef, useState } from "react";

import { problemFrom } from "../api/errors";
import {
  CUTOUT_FAILED,
  type Photo,
  PhotoProblem,
  type PhotoRef,
  UPLOAD_FAILED,
  useRemoveBackground,
  useUploadPhoto,
} from "./photos";
import { useCreateItems } from "./wardrobe";

/** The most pieces on the list at once. */
export const MAX_PIECES = 20;

type Colours = {
  color_primary: string;
  color_hex: string | null;
};

/** One photo on its way to becoming an item. */
export type Piece = Colours & {
  key: string;
  /** The chosen photo itself, shown until it's uploaded. */
  asset: ImagePickerAsset;
  /** What is being done, or waiting its turn. */
  work: "upload" | "clean" | null;
  photo: PhotoRef | null;
  /** From before its background was removed. */
  before: (Colours & { photo: PhotoRef }) | null;
  /** The colour the photo suggested, to tell it from one the person chose. */
  suggested: string | null;
  category_id: string;
  problem: string | null;
  /** The last save got no answer, so the item may exist: a new photo now could make a second. */
  unsure: boolean;
};

/** What a save did, and whether that was all of them with the page still in front of the person. */
export type Saved = { added: number; done: boolean };

const NO_ANSWER =
  "WearWise didn't answer. Press Add again; a piece that was already saved isn't added twice.";
const PROBABLY_SAVED =
  "This piece was probably saved already. Check your wardrobe, then take it off this list.";
const PHOTO_GONE = "This photo has to be uploaded again before you add it.";

export const isReady = (piece: Piece) =>
  Boolean(
    piece.photo && !piece.work && piece.category_id && piece.color_primary,
  );

function withPhoto(piece: Piece, photo: Photo): Piece {
  const next = {
    ...piece,
    photo,
    work: null,
    problem: null,
    color_hex: photo.dominant_hex,
  };
  const { suggested_color } = photo;
  // A colour the person chose stays; one an earlier photo suggested doesn't.
  if (
    suggested_color &&
    (!piece.color_primary || piece.color_primary === piece.suggested)
  ) {
    next.color_primary = suggested_color;
    next.suggested = suggested_color;
  }
  return next;
}

/**
 * Several photos at once, each becoming a piece to check and save, as the website's
 * apps/web/lib/several.ts.
 */
export function usePieces() {
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [saving, setSaving] = useState(false);
  const upload = useUploadPhoto();
  const removeBackground = useRemoveBackground();
  const { create, refresh } = useCreateItems();

  // The server works on one photo at a time, so they're sent one after another.
  const queue = useRef(Promise.resolve());
  const removed = useRef(new Set<string>());
  const count = useRef(0);
  const open = useRef(true);
  // A second press before the screen shows it's saving would send everything twice.
  const sending = useRef(false);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const change = (key: string, update: (piece: Piece) => Piece) =>
    setPieces((all) => all.map((p) => (p.key === key ? update(p) : p)));

  function work(key: string, job: () => Promise<Photo>, failed: string) {
    queue.current = queue.current.then(async () => {
      if (!open.current || removed.current.has(key)) return;
      try {
        const photo = await job();
        change(key, (piece) => withPhoto(piece, photo));
      } catch (error) {
        const problem = error instanceof PhotoProblem ? error.message : failed;
        change(key, (piece) => ({ ...piece, work: null, problem }));
      }
    });
  }

  const send = (key: string, asset: ImagePickerAsset) =>
    work(key, () => upload.mutateAsync(asset), UPLOAD_FAILED);

  /** Put the photos on the list and upload them. Returns how many didn't fit. */
  function add(assets: ImagePickerAsset[]): number {
    const fitting = assets.slice(0, MAX_PIECES - pieces.length);
    const added = fitting.map((asset): Piece => {
      count.current += 1;
      return {
        key: String(count.current),
        asset,
        work: "upload",
        photo: null,
        before: null,
        suggested: null,
        category_id: "",
        color_primary: "",
        color_hex: null,
        problem: null,
        unsure: false,
      };
    });
    setPieces((all) => [...all, ...added]);
    added.forEach((piece) => send(piece.key, piece.asset));
    return assets.length - fitting.length;
  }

  function retry(piece: Piece) {
    change(piece.key, (p) => ({ ...p, work: "upload", problem: null }));
    send(piece.key, piece.asset);
  }

  function clean(piece: Piece) {
    const { photo } = piece;
    if (!photo) return;
    change(piece.key, (p) => ({ ...p, work: "clean", problem: null }));
    work(
      piece.key,
      async () => {
        const cleaned = await removeBackground.mutateAsync(photo.id);
        change(piece.key, (p) => ({
          ...p,
          before: {
            photo,
            color_primary: p.color_primary,
            color_hex: p.color_hex,
          },
        }));
        return cleaned;
      },
      CUTOUT_FAILED,
    );
  }

  function restore(key: string) {
    change(key, (piece) => {
      if (!piece.before) return piece;
      const { photo, color_hex, color_primary } = piece.before;
      const next = { ...piece, photo, color_hex, before: null, problem: null };
      // Only a suggestion is taken back, not a colour chosen since.
      if (piece.suggested && piece.color_primary === piece.suggested) {
        next.color_primary = color_primary;
        next.suggested = color_primary || null;
      }
      return next;
    });
  }

  function remove(key: string) {
    removed.current.add(key);
    setPieces((all) => all.filter((piece) => piece.key !== key));
  }

  /** Save the pieces that are ready, one by one. Those that fail stay, with the reason. */
  async function save(): Promise<Saved> {
    if (sending.current) return { added: 0, done: false };
    sending.current = true;
    let added = 0;
    setSaving(true);
    for (const piece of pieces.filter(isReady)) {
      try {
        await create({
          category_id: piece.category_id,
          color_primary: piece.color_primary,
          color_hex: piece.color_hex,
          photo_id: piece.photo?.id,
        });
        remove(piece.key);
        added += 1;
      } catch (error) {
        const { code, message, fields } = problemFrom(error);
        // The rest would fail the same way.
        if (code === "network") {
          change(piece.key, (p) => ({
            ...p,
            problem: NO_ANSWER,
            unsure: true,
          }));
          break;
        }
        // The photo belongs to an item already, or waited over a day and was cleaned up.
        if (fields.photo_id) {
          change(piece.key, (p) =>
            p.unsure
              ? { ...p, problem: PROBABLY_SAVED }
              : { ...p, photo: null, before: null, problem: PHOTO_GONE },
          );
          continue;
        }
        const problem = Object.values(fields)[0] ?? message;
        change(piece.key, (p) => ({ ...p, problem, unsure: false }));
      }
    }
    // Once for all of them: every open list loads again.
    if (added > 0) await refresh();
    sending.current = false;
    setSaving(false);
    return { added, done: added === pieces.length && open.current };
  }

  return { pieces, saving, add, change, retry, clean, restore, remove, save };
}
