"use client";

import { ZoomIn, ZoomOut } from "lucide-react";
import { Slider } from "radix-ui";
import { useCallback, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { NETWORK_ERROR } from "@/lib/api/errors";
import {
  centred,
  type Crop,
  MAX_ZOOM,
  MIN_ZOOM,
  MOVE_STEP,
  moveBy,
  type Size,
  visibleSide,
  ZOOM_STEP,
  zoomTo,
} from "@/lib/crop";
import { PhotoProblem } from "@/lib/photo-upload";
import { cropToBlob, useUploadProfilePhoto } from "@/lib/profile-photo";
import { cn, focusRing } from "@/lib/utils";

type View = { size: Size; crop: Crop };
type Point = { x: number; y: number };

function step(view: View): number {
  return MOVE_STEP * visibleSide(view.size, view.crop.zoom);
}

/** What each key does while the photo has focus. The arrows move the photo, not the frame. */
const KEYS: Record<string, (view: View) => Crop> = {
  ArrowLeft: (view) => moveBy(view.crop, step(view), 0, view.size),
  ArrowRight: (view) => moveBy(view.crop, -step(view), 0, view.size),
  ArrowUp: (view) => moveBy(view.crop, 0, step(view), view.size),
  ArrowDown: (view) => moveBy(view.crop, 0, -step(view), view.size),
  "+": (view) => zoomTo(view.crop, view.crop.zoom + ZOOM_STEP, view.size),
  // The + key without Shift, on most keyboards.
  "=": (view) => zoomTo(view.crop, view.crop.zoom + ZOOM_STEP, view.size),
  "-": (view) => zoomTo(view.crop, view.crop.zoom - ZOOM_STEP, view.size),
};

/** Where the photo sits, in shares of the frame, so it doesn't depend on the frame's size. */
function placement({ size, crop }: View): React.CSSProperties {
  const side = visibleSide(size, crop.zoom);
  return {
    width: `${(size.width / side) * 100}%`,
    height: `${(size.height / side) * 100}%`,
    left: `${(0.5 - crop.x / side) * 100}%`,
    top: `${(0.5 - crop.y / side) * 100}%`,
  };
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

type PhotoCropDialogProps = {
  open: boolean;
  /** The chosen photo, upright and shrunk, as an object URL. */
  src: string | null;
  onClose: () => void;
  /** Gets focus when the dialog closes. */
  returnFocusTo: React.RefObject<HTMLElement | null>;
};

/** Choose the square of the photo to keep; what's inside the circle shows as the avatar. */
export function PhotoCropDialog({
  open,
  src,
  onClose,
  returnFocusTo,
}: PhotoCropDialogProps) {
  // While the photo is being saved the dialog stays open, so the outcome has somewhere to show.
  const [saving, setSaving] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !saving) onClose();
      }}
    >
      <DialogContent
        closeDisabled={saving}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocusTo.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Crop your photo</DialogTitle>
          <DialogDescription>
            What&apos;s inside the circle shows as your avatar.
          </DialogDescription>
        </DialogHeader>
        {src && (
          <CropEditor
            src={src}
            saving={saving}
            setSaving={setSaving}
            onSaved={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function CropEditor({
  src,
  saving,
  setSaving,
  onSaved,
}: {
  src: string;
  saving: boolean;
  setSaving: (saving: boolean) => void;
  onSaved: () => void;
}) {
  const hintId = useId();
  const zoomId = useId();
  const image = useRef<HTMLImageElement>(null);
  // The pointers (fingers, a mouse, or a pen) pressed on the photo, by id.
  const pointers = useRef(new Map<number, Point>());
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState<string | null>(null);
  const upload = useUploadProfilePhoto();

  const change = useCallback(
    (next: (view: View) => Crop) =>
      setView((current) => current && { ...current, crop: next(current) }),
    [],
  );

  // React listens for the wheel passively, so it can't stop the page scrolling; this can.
  const frame = useCallback(
    (node: HTMLDivElement | null) => {
      if (!node) return;
      function wheel(event: WheelEvent) {
        event.preventDefault();
        const factor = Math.exp(-event.deltaY / 500);
        change((view) => zoomTo(view.crop, view.crop.zoom * factor, view.size));
      }
      node.addEventListener("wheel", wheel, { passive: false });
      return () => node.removeEventListener("wheel", wheel);
    },
    [change],
  );

  async function save() {
    if (!view || !image.current || saving) return;
    setError(null);
    setSaving(true);
    try {
      await upload.mutateAsync(
        await cropToBlob(image.current, view.size, view.crop),
      );
      toast.success("Photo saved");
      onSaved();
    } catch (failure) {
      setError(
        failure instanceof PhotoProblem ? failure.message : NETWORK_ERROR,
      );
    } finally {
      setSaving(false);
    }
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      void save();
      return;
    }
    const next = KEYS[event.key];
    if (!next) return;
    event.preventDefault();
    change(next);
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (!view || event.button !== 0) return;
    // Keep getting this pointer's moves even when it leaves the frame.
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const down = pointers.current;
    const before = down.get(event.pointerId);
    if (!before) return;
    const after = { x: event.clientX, y: event.clientY };
    down.set(event.pointerId, after);
    if (down.size === 1) {
      // One finger or the mouse drags the photo. The frame's width shows one visible side.
      const width = event.currentTarget.getBoundingClientRect().width;
      if (!width) return;
      change((view) => {
        const scale = visibleSide(view.size, view.crop.zoom) / width;
        return moveBy(
          view.crop,
          (before.x - after.x) * scale,
          (before.y - after.y) * scale,
          view.size,
        );
      });
    } else if (down.size === 2) {
      // Two fingers zoom by how much further apart they move.
      const other = [...down].find(([id]) => id !== event.pointerId)?.[1];
      if (!other) return;
      const was = distance(before, other);
      const now = distance(after, other);
      if (was > 0) {
        change((view) =>
          zoomTo(view.crop, (view.crop.zoom * now) / was, view.size),
        );
      }
    }
  }

  function release(event: React.PointerEvent<HTMLDivElement>) {
    pointers.current.delete(event.pointerId);
  }

  return (
    <div className="flex flex-col gap-4">
      <div
        ref={frame}
        role="group"
        aria-label="Photo to crop"
        aria-describedby={hintId}
        tabIndex={0}
        className={cn(
          "relative mx-auto aspect-square w-full max-w-80 touch-none overflow-hidden rounded-lg bg-tile select-none",
          view && "cursor-grab active:cursor-grabbing",
          focusRing,
        )}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
      >
        {/* A photo from this device, shown only here, so Next's image optimiser has no part. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={image}
          src={src}
          alt=""
          draggable={false}
          className={cn("absolute max-w-none", !view && "invisible")}
          style={view ? placement(view) : undefined}
          onLoad={(event) => {
            const { naturalWidth: width, naturalHeight: height } =
              event.currentTarget;
            setView({
              size: { width, height },
              crop: centred({ width, height }),
            });
          }}
        />
        {/* Shades the corners, which the round avatar doesn't show; the edge shows on any photo. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-full border border-line-strong"
          style={{
            boxShadow:
              "0 0 0 100vmax color-mix(in srgb, var(--color-paper) 70%, transparent)",
          }}
        />
      </div>
      <p id={hintId} className="text-sm text-ink-soft">
        Drag the photo to move it. Pinch, scroll, or use the slider to zoom.
        With a keyboard, the arrow keys move it, plus and minus zoom, and Enter
        saves.
      </p>
      <div className="flex items-center gap-3">
        <span id={zoomId} className="text-sm font-medium">
          Zoom
        </span>
        <ZoomOut aria-hidden className="size-5 shrink-0 text-ink-soft" />
        <Slider.Root
          className="relative flex h-11 grow touch-none items-center select-none"
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step={0.05}
          value={[view?.crop.zoom ?? MIN_ZOOM]}
          disabled={!view}
          onValueChange={(values) =>
            change((current) =>
              zoomTo(
                current.crop,
                values[0] ?? current.crop.zoom,
                current.size,
              ),
            )
          }
        >
          <Slider.Track className="relative h-1 grow rounded-full bg-line">
            <Slider.Range className="absolute h-full rounded-full bg-indigo" />
          </Slider.Track>
          <Slider.Thumb
            aria-labelledby={zoomId}
            // A pinch or the wheel leaves long decimals; read it as a whole percentage.
            aria-valuetext={`${Math.round((view?.crop.zoom ?? MIN_ZOOM) * 100)}%`}
            className={cn(
              "block size-6 rounded-full border-2 border-indigo bg-surface",
              focusRing,
            )}
          />
        </Slider.Root>
        <ZoomIn aria-hidden className="size-5 shrink-0 text-ink-soft" />
      </div>
      {error && (
        <p role="alert" className="text-sm text-skip">
          {error}
        </p>
      )}
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="secondary" disabled={saving}>
            Cancel
          </Button>
        </DialogClose>
        <Button
          type="button"
          disabled={!view}
          loading={saving}
          onClick={() => void save()}
        >
          Save photo
        </Button>
      </DialogFooter>
    </div>
  );
}
