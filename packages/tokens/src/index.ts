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
  paper: "#f4f5f3",
  surface: "#ffffff",
  tile: "#e8eae7",
  line: "#d9dcd8",
  // Borders of inputs and selects: 3.5:1 on white, 3.2:1 on paper, so the box is visible.
  "line-strong": "#858a91",
  ink: "#1b1d20",
  "ink-soft": "#5a5f66",
  indigo: "#2c3a82",
  buy: "#1f7a4d",
  consider: "#8a5a00",
  skip: "#b3261e",
  // Text and icons on ink, indigo, or verdict fills (buttons, checked boxes, tooltips).
  "on-ink": "#ffffff",
  // Marks drawn on a garment's own colour (a light swatch): the same in both themes.
  "on-light": "#1b1d20",
  white: "#ffffff",
} as const;

export type ColorName = keyof typeof light;

/** The dark theme: the same roles, lightness turned around. Every role has a value. */
export const dark: Record<ColorName, string> = {
  ...light,
  paper: "#121417",
  surface: "#1c1f23",
  tile: "#272b31",
  line: "#343941",
  "line-strong": "#7d8590",
  ink: "#eceef1",
  "ink-soft": "#a7aeb8",
  indigo: "#aab7ff",
  buy: "#5fcc95",
  consider: "#e3b458",
  skip: "#ff9086",
  "on-ink": "#121417",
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
  light: "0 12px 32px -8px rgb(27 29 32 / 0.2), 0 2px 6px rgb(27 29 32 / 0.08)",
  dark: "0 12px 32px -8px rgb(0 0 0 / 0.6), 0 2px 6px rgb(0 0 0 / 0.4)",
} as const;
