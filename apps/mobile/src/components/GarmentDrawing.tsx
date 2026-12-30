import {
  DRAWING_SIZE,
  type GarmentDrawing as Drawing,
  seamColor,
} from "@wearwise/tokens/garments";
import Svg, { Path } from "react-native-svg";

import { useTheme } from "../theme";

const ROUND = { strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** A garment drawn in its own colour, in place of a photo; its label comes from ItemPhoto. */
export function GarmentDrawing({
  drawing,
  hex,
}: {
  drawing: Drawing;
  hex: string | null | undefined;
}) {
  const { colors } = useTheme();
  const { cord, body, lines } = drawing;
  const fill = hex ?? colors.line;
  const outline = colors["line-strong"];
  return (
    <Svg
      width="100%"
      height="100%"
      // A little room around the square, so an outline at its edge isn't cut.
      viewBox={`-2 -2 ${DRAWING_SIZE + 4} ${DRAWING_SIZE + 4}`}
    >
      {cord && (
        <>
          <Path
            d={cord.d}
            fill="none"
            stroke={outline}
            strokeWidth={cord.width + 2.4}
            {...ROUND}
          />
          <Path
            d={cord.d}
            fill="none"
            stroke={fill}
            strokeWidth={cord.width}
            {...ROUND}
          />
        </>
      )}
      {body && (
        <Path
          d={body}
          fill={fill}
          stroke={outline}
          strokeWidth={1.2}
          {...ROUND}
        />
      )}
      {lines && (
        <Path
          d={lines}
          fill="none"
          stroke={hex ? seamColor(hex) : colors["ink-soft"]}
          strokeOpacity={0.45}
          strokeWidth={1.4}
          {...ROUND}
        />
      )}
    </Svg>
  );
}
