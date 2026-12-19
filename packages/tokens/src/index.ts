/**
 * WearWise's design tokens (docs/DESIGN_SYSTEM.md): one source for the website and the phone apps.
 * The website's CSS variables are written from these by `pnpm --filter web tokens`
 * (apps/web/app/tokens.css); CI fails if that file is out of date. Contrast is checked by
 * contrast.test.ts.
 *
 * Plain data only, so Node can run the website's script on this file directly.
 */

/** The light theme's colours: the roles in docs/DESIGN_SYSTEM.md. */
export const light = {
  paper: "#f7f4ef",
  surface: "#ffffff",
  tile: "#ece7df",
  line: "#e2dcd3",
  // Borders of inputs and selects: 3.6:1 on white, 3.3:1 on paper, so the box is visible.
  "line-strong": "#8c857b",
  ink: "#1c1e26",
  "ink-soft": "#5e5a55",
  // What you can tap: primary buttons, links, selected states, focus rings.
  denim: "#2b3f8f",
  // Highlights only (a challenge, the pause before buying): never a button, link, verdict or error.
  clay: "#a84a28",
  "clay-tint": "#fbede6",
  buy: "#1f7a4d",
  consider: "#8a5a00",
  skip: "#b3261e",
  // Text and icons on ink, denim, or verdict fills (buttons, checked boxes, tooltips).
  "on-ink": "#ffffff",
  // Marks drawn on a garment's own colour (a light swatch): the same in both themes.
  "on-light": "#1c1e26",
  white: "#ffffff",
} as const;

export type ColorName = keyof typeof light;

/** The dark theme: the same roles, lightness turned around. Every role has a value. */
export const dark: Record<ColorName, string> = {
  ...light,
  paper: "#14151b",
  surface: "#1d1f27",
  tile: "#272b31",
  line: "#343941",
  "line-strong": "#7d8590",
  ink: "#f1eee9",
  "ink-soft": "#b3ada5",
  denim: "#9db0ff",
  clay: "#f0a07e",
  "clay-tint": "#33241f",
  buy: "#5fcc95",
  consider: "#e3b458",
  skip: "#ff9086",
  "on-ink": "#14151b",
};

/**
 * The type scale: 12, 14, 16, 20, 28, 40 px. Text at 1.5 line height, display sizes at 1.15.
 * Sizes are in px; the website writes them in rem, so they follow the browser's font size.
 */
export const typeScale = {
  xs: { size: 12, lineHeight: 1.5 },
  sm: { size: 14, lineHeight: 1.5 },
  base: { size: 16, lineHeight: 1.5 },
  lg: { size: 20, lineHeight: 1.5 },
  xl: { size: 28, lineHeight: 1.15 },
  "2xl": { size: 40, lineHeight: 1.15 },
} as const;

/** The one shadow, for floating layers only: dialogs, menus, sheets, toasts. */
export const shadowFloat = {
  light: "0 12px 32px -8px rgb(28 30 38 / 0.2), 0 2px 6px rgb(28 30 38 / 0.08)",
  dark: "0 12px 32px -8px rgb(0 0 0 / 0.6), 0 2px 6px rgb(0 0 0 / 0.4)",
} as const;

/** The spacing scale (docs/DESIGN_SYSTEM.md, "Shape and space"), in px. */
export const space = [4, 8, 12, 16, 24, 32, 48, 64] as const;

/** Corner radii by role, in px: photo tiles and cards, inputs and buttons, chips. */
export const radius = { card: 12, control: 8, chip: 9999 } as const;

/** The smallest size of anything you can tap, in px (points on a phone). */
export const minTarget = 44;
