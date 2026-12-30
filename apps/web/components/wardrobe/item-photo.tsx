"use client";

import { garmentDrawing, type GarmentKind } from "@wearwise/tokens/garments";

import { GarmentDrawing } from "@/components/wardrobe/garment-drawing";
import { useApiPhoto } from "@/lib/api-photo";
import { cn } from "@/lib/utils";
import type { PhotoRef } from "@/lib/wardrobe";

type ItemPhotoProps = {
  photo: PhotoRef | null | undefined;
  /** Built from the item's name, colour, and category. */
  alt: string;
  /** Its category and slot (the item itself will do): which garment to draw without a photo. */
  kind: GarmentKind | null | undefined;
  /** The colour it's drawn in. */
  hex: string | null | undefined;
  /** A shop's own picture (a shopping candidate), used when there's no photo. */
  imageUrl?: string | null;
  size?: "thumb" | "full";
  className?: string;
};

/**
 * The item's photo, or, without one, a drawing of that kind of garment in its colour.
 * Photos come from the API, which checks they belong to the person.
 */
export function ItemPhoto({
  photo,
  alt,
  kind,
  hex,
  imageUrl,
  size = "thumb",
  className,
}: ItemPhotoProps) {
  const own = useApiPhoto(
    photo ? (size === "thumb" ? photo.thumb_url : photo.url) : null,
  );
  if (photo) {
    return (
      // A private photo behind the login, so it can't go through Next's image optimiser.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={own.src ?? undefined}
        onError={own.onError}
        alt={alt}
        width={photo.width}
        height={photo.height}
        loading={size === "thumb" ? "lazy" : "eager"}
        decoding="async"
        className={cn("h-auto object-contain", className)}
      />
    );
  }
  if (imageUrl) {
    return (
      // A shop's picture, loaded from the shop without saying which page it's on.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={imageUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        loading={size === "thumb" ? "lazy" : "eager"}
        decoding="async"
        className={cn("h-auto object-contain", className)}
      />
    );
  }
  const drawing = garmentDrawing(kind);
  if (drawing) {
    return (
      <div
        role="img"
        aria-label={`${alt}, no photo`}
        className={cn("size-full", className)}
      >
        <GarmentDrawing drawing={drawing} hex={hex} />
      </div>
    );
  }
  // A kind with no drawing, such as an accessory someone named themselves: a block of colour.
  return (
    <div
      role="img"
      aria-label={`${alt}, no photo`}
      className={cn(
        "aspect-square w-3/5 rounded-xl border border-line-strong/40",
        className,
      )}
      style={{ background: hex ?? "var(--color-line)" }}
    />
  );
}
