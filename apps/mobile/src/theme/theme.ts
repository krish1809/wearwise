import {
  type ColorName,
  dark,
  light,
  minTarget,
  radius,
  space,
  typeScale,
} from "@wearwise/tokens";

import { fonts } from "./fonts";

export type Scheme = "light" | "dark";

export type Theme = {
  scheme: Scheme;
  colors: Record<ColorName, string>;
  space: typeof space;
  radius: typeof radius;
  minTarget: number;
  fonts: typeof fonts;
  type: typeof typeScale;
};

/** Everything a component needs to draw itself in one theme, from the shared tokens. */
export function makeTheme(scheme: Scheme): Theme {
  return {
    scheme,
    colors: scheme === "dark" ? dark : light,
    space,
    radius,
    minTarget,
    fonts,
    type: typeScale,
  };
}

/** A text style from the type scale: line height in points, as React Native wants it. */
export function textSize(size: keyof typeof typeScale) {
  const { size: fontSize, lineHeight } = typeScale[size];
  return { fontSize, lineHeight: Math.round(fontSize * lineHeight) };
}
