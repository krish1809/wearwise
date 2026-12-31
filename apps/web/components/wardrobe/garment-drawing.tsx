import {
  DRAWING_SIZE,
  type GarmentDrawing as Drawing,
  seamColor,
} from "@wearwise/tokens/garments";

/** A garment drawn in its own colour, in place of a photo; its label comes from ItemPhoto. */
export function GarmentDrawing({
  drawing,
  hex,
}: {
  drawing: Drawing;
  hex: string | null | undefined;
}) {
  const { cord, body, lines } = drawing;
  const fill = hex ?? "var(--color-line)";
  const outline = "var(--color-line-strong)";
  return (
    <svg
      // A little room around the square, so an outline at its edge isn't cut.
      viewBox={`-2 -2 ${DRAWING_SIZE + 4} ${DRAWING_SIZE + 4}`}
      aria-hidden
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-full"
    >
      {cord && (
        <>
          <path d={cord.d} stroke={outline} strokeWidth={cord.width + 2.4} />
          <path d={cord.d} stroke={fill} strokeWidth={cord.width} />
        </>
      )}
      {body && <path d={body} fill={fill} stroke={outline} strokeWidth={1.2} />}
      {lines && (
        <path
          d={lines}
          stroke={hex ? seamColor(hex) : "var(--color-ink-soft)"}
          strokeOpacity={0.45}
          strokeWidth={1.4}
        />
      )}
    </svg>
  );
}
