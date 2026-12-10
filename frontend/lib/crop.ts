// Cropping a photo to a square: which part of the photo shows in the square frame. The crop
// is kept in the photo's own pixels, so it doesn't depend on how big the frame is on screen.

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;
/** One press of an arrow key moves the photo by this share of what's visible. */
export const MOVE_STEP = 0.05;
/** One press of + or - zooms by this much. */
export const ZOOM_STEP = 0.25;

export type Size = { width: number; height: number };

/** The centre of the visible square, in the photo's pixels, and the zoom: at 1, the photo's
 * short side just fills the frame. */
export type Crop = { x: number; y: number; zoom: number };

export function centred(size: Size): Crop {
  return { x: size.width / 2, y: size.height / 2, zoom: MIN_ZOOM };
}

/** The side of the visible square, in the photo's pixels. */
export function visibleSide(size: Size, zoom: number): number {
  return Math.min(size.width, size.height) / zoom;
}

/** The crop brought back inside its limits, so the square always lies within the photo. */
export function clamp(crop: Crop, size: Size): Crop {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, crop.zoom));
  const half = visibleSide(size, zoom) / 2;
  return {
    zoom,
    x: Math.min(size.width - half, Math.max(half, crop.x)),
    y: Math.min(size.height - half, Math.max(half, crop.y)),
  };
}

/** Moved by a distance in the photo's pixels. */
export function moveBy(crop: Crop, dx: number, dy: number, size: Size): Crop {
  return clamp({ ...crop, x: crop.x + dx, y: crop.y + dy }, size);
}

/** Zoomed about the centre of the frame. */
export function zoomTo(crop: Crop, zoom: number, size: Size): Crop {
  return clamp({ ...crop, zoom }, size);
}

/** The square to cut out, in the photo's pixels. */
export function square(
  crop: Crop,
  size: Size,
): { left: number; top: number; side: number } {
  const side = visibleSide(size, crop.zoom);
  return { left: crop.x - side / 2, top: crop.y - side / 2, side };
}
