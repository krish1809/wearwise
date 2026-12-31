"use client";

import { useEffect, useRef, useState } from "react";

import { problemFrom } from "@/lib/api/errors";
import { PhotoProblem } from "@/lib/photo-upload";
import {
  type Photo,
  type PhotoRef,
  useCreateItem,
  useRemoveBackground,
  useUploadPhoto,
} from "@/lib/wardrobe";

/** The most pieces on the list at once. */
export const MAX_PIECES = 20;

type Colours = {
  color_primary: string;
  color_hex: string | null;
};

/** One photo on its way to becoming an item. */
export type Piece = Colours & {
  key: string;
  file: File;
  /** The chosen file itself, shown until it's uploaded. */
  preview: string;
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

/** Several photos at once, each becoming a piece to check and save. */
export function usePieces() {
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [saving, setSaving] = useState(false);
  const upload = useUploadPhoto();
  const removeBackground = useRemoveBackground();
  const create = useCreateItem();

  // The server works on one photo at a time, so they're sent one after another.
  const queue = useRef(Promise.resolve());
  const removed = useRef(new Set<string>());
  const previews = useRef(new Map<string, string>());
  const open = useRef(true);
  const paused = useRef<(() => void)[]>([]);
  // A second press before the screen shows it's saving would send everything twice.
  const sending = useRef(false);
  useEffect(() => {
    // Next keeps a page that was left, hidden, and shows it again as it was. The photos stop
    // going up while the page isn't open, and carry on when the person comes back.
    open.current = true;
    paused.current.splice(0).forEach((resume) => resume());
    return () => {
      open.current = false;
    };
  }, []);

  const change = (key: string, update: (piece: Piece) => Piece) =>
    setPieces((all) => all.map((p) => (p.key === key ? update(p) : p)));

  function work(key: string, job: () => Promise<Photo>, failed: string) {
    queue.current = queue.current.then(async () => {
      if (removed.current.has(key)) return;
      if (!open.current) {
        paused.current.push(() => work(key, job, failed));
        return;
      }
      try {
        const photo = await job();
        change(key, (piece) => withPhoto(piece, photo));
      } catch (error) {
        const problem = error instanceof PhotoProblem ? error.message : failed;
        change(key, (piece) => ({ ...piece, work: null, problem }));
      }
    });
  }

  const send = (key: string, file: File) =>
    work(
      key,
      () => upload.mutateAsync(file),
      "Couldn't upload the photo. Check your connection and try again.",
    );

  /** Put the photos on the list and upload them. Returns how many didn't fit. */
  function add(files: File[]): number {
    const fitting = files.slice(0, MAX_PIECES - pieces.length);
    const added = fitting.map((file): Piece => {
      const key = crypto.randomUUID();
      const preview = URL.createObjectURL(file);
      previews.current.set(key, preview);
      return {
        key,
        file,
        preview,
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
    added.forEach((piece) => send(piece.key, piece.file));
    return files.length - fitting.length;
  }

  function retry(piece: Piece) {
    change(piece.key, (p) => ({ ...p, work: "upload", problem: null }));
    send(piece.key, piece.file);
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
      "Couldn't remove the background. Check your connection and try again.",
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
    const preview = previews.current.get(key);
    if (preview) URL.revokeObjectURL(preview);
    previews.current.delete(key);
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
        await create.mutateAsync({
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
    sending.current = false;
    setSaving(false);
    return { added, done: added === pieces.length && open.current };
  }

  return { pieces, saving, add, change, retry, clean, restore, remove, save };
}
