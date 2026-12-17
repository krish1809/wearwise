/**
 * Writes app/tokens.css, the website's CSS variables for the design tokens, from
 * packages/tokens. Run `pnpm --filter web tokens` after changing a token; CI fails if the file
 * is out of date.
 *
 * Node runs this TypeScript file directly (type stripping), so it needs no build step; .mts
 * marks it as an ES module.
 */
import { writeFileSync } from "node:fs";

import {
  type ColorName,
  dark,
  light,
  shadowFloat,
  typeScale,
} from "@wearwise/tokens";

const rem = (px: number) => `${px / 16}rem`;

const colors = (Object.keys(light) as ColorName[]).map(
  (name) => `  --color-${name}: ${light[name]};`,
);
const darkColors = (Object.keys(light) as ColorName[])
  .filter((name) => dark[name] !== light[name])
  .map((name) => `  --color-${name}: ${dark[name]};`);
const text = Object.entries(typeScale).flatMap(
  ([name, { size, lineHeight }]) => [
    `  --text-${name}: ${rem(size)};`,
    `  --text-${name}--line-height: ${lineHeight};`,
  ],
);

const css = `/*
  Generated from packages/tokens by \`pnpm --filter web tokens\`. Don't edit: change the tokens
  and run it again. The light values are Tailwind theme variables; the dark theme redefines
  the colours that change (globals.css sets color-scheme).
*/
@theme {
  --color-*: initial;
${colors.join("\n")}

  --text-*: initial;
${text.join("\n")}

  --shadow-*: initial;
  --shadow-float: ${shadowFloat.light};
}

:root[data-theme="dark"] {
${darkColors.join("\n")}
  --shadow-float: ${shadowFloat.dark};
}
`;

writeFileSync(new URL("../app/tokens.css", import.meta.url), css);
