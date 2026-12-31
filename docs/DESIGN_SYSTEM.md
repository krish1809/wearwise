# Design system

The visual direction for WearWise. M1 turns this into tokens and components, with a `/styleguide` page that is checked against this file before anything else is built on top.

## Direction

**A photo studio backdrop, not a shop window.** The clothes are the most colourful thing on the screen. Everything else is warm off-white, like unbleached cotton a stylist lays garments on: quiet, even, warm. The usability comes from shopping apps (photo grids, filter chips, sort, sticky filters); the look does not. No sale banners, no brand colours shouting, no carousels.

It should feel light and calm, and equally at home showing a sherwani, a hoodie, or a saree. Nothing in the chrome should read as menswear or womenswear.

**Denim and clay (D67, chosen 2026-12-17).** Deep denim blue for everything you can tap, and a clay accent for the few moments that matter. The website and the phone apps use the same values, from the shared tokens. It replaced the earlier grey-and-indigo palette (D18, D48) in M14.

## Colour

| Token | Hex | Use |
|---|---|---|
| `paper` | `#F7F4EF` | Page background ("cotton") |
| `surface` | `#FFFFFF` | Cards, sheets, inputs |
| `tile` | `#ECE7DF` | Behind every garment photo ("linen") |
| `line` | `#E2DCD3` | Dividers and card edges (decorative; never the only cue) |
| `line-strong` | `#8C857B` | Borders of inputs and selects: 3.7:1 on `surface`, 3.3:1 on `paper` |
| `ink` | `#1C1E26` | Text |
| `ink-soft` | `#5E5A55` | Secondary text |
| `denim` | `#2B3F8F` | Primary buttons, links, selected states, focus ring, active tab |
| `clay` | `#A84A28` | Highlights only: today's outfit, a new pick, a streak |
| `clay-tint` | `#FBEDE6` | The background of a clay highlight |
| `buy` | `#1F7A4D` | Buy verdict, success |
| `consider` | `#8A5A00` | Consider verdict, warnings |
| `skip` | `#B3261E` | Skip verdict, errors, destructive actions |

Measured contrast (WCAG 2.2): `ink` on `paper` 15.2:1, `ink-soft` on `paper` 6.2:1, `denim` on `paper` 8.7:1, `on-ink` on `denim` 9.5:1, `clay` on `paper` 5.2:1 and on `clay-tint` 5.0:1, verdict colours on `surface` all above 5:1. All pass AA for body text.

Rules:
- **Denim is what you can tap.** Primary buttons are `denim` with `on-ink` text; links, selected chips, the focus ring, and the active tab are denim.
- **Clay is for highlights only,** and rare: about 60% warm neutrals, 30% ink and surfaces, 10% denim and clay together, with clay under a fifth of that 10%. Clay text sits on `clay-tint` or a plain surface. It is never a button, a link, a verdict, or an error, so it can't be mistaken for `skip`, which is also a warm red.
- **Why these two:** denim and clay sit opposite each other on the colour wheel, so a little clay stands out against the blue without a second loud colour. Warm neutrals flatter skin tones and fabric photos more than cold greys do. Denim is the colour of the clothes themselves, not any retailer's brand colour.
- Verdict colours appear only on verdicts and system messages, always with an icon or word, never colour alone.
- No gradients. No coloured section backgrounds (a clay highlight card is the one tinted block).
- Depth comes from `tile` against `surface` against `paper`, not from shadows. One soft shadow is allowed, on floating layers only (dialogs, menus, the add button).

Two more tokens carry text on filled shapes: `on-ink` (`#FFFFFF`; text and icons on a `denim`, `ink`, or verdict fill, such as a primary button) and `on-light` (`#1C1E26`; a tick on a light swatch). Never write `white` or `black` in a component; use these.

### Dark theme (M10b, D48; colours D67)

The same tokens with dark values, under `:root[data-theme="dark"]` on the website and from the phone's setting in the apps. The account menu offers Like this device, Light, and Dark; on the website the choice is kept in the browser and applied by a small script in the page head before anything paints, so a dark page never flashes light.

| Token | Dark | Token | Dark |
|---|---|---|---|
| `paper` | `#14151B` | `ink` | `#F1EEE9` |
| `surface` | `#1D1F27` | `ink-soft` | `#B3ADA5` |
| `tile` | `#272B31` | `denim` | `#9DB0FF` |
| `line` | `#343941` | `clay` | `#F0A07E` |
| `line-strong` | `#7D8590` | `clay-tint` | `#33241F` |
| `on-ink` | `#14151B` | `buy` | `#5FCC95` |
| | | `consider` | `#E3B458` |
| | | `skip` | `#FF9086` |

`tile`, `line`, and `line-strong` keep their earlier dark values, which the design canvas didn't change, and `clay-tint` was chosen to pass contrast (clay on it 7.1:1, ink 12.8:1); all four can still be adjusted in the Denim and clay slice. Primary buttons are `denim` with `on-ink` text, so in dark they are light blue with dark text (8.8:1). A test measures every text pair at 4.5:1 or more and every input edge at 3:1 or more, in both themes; a colour change that breaks one fails CI.

## Type

| Role | Typeface | Notes |
|---|---|---|
| Display | Bricolage Grotesque | Page titles, outfit names, big numbers. Weight 600, tight tracking, sentence case. |
| Text and UI | Instrument Sans | Everything else. Weights 400 and 500. |

Both are on Google Fonts. Load them with `next/font` so they are self-hosted.

Scale (px): 12, 14, 16, 20, 28, 40. Body is 16 on desktop and phone. Line height 1.5 for text, 1.15 for display. Prices and counts use tabular numerals.

Rules:
- Sentence case everywhere, including buttons and labels. No all-caps labels.
- No decorative labels above headings. A heading is enough.
- Line length under 75 characters for any paragraph.

## Shape and space

- Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64.
- Radius: 12 px on photo tiles and cards, 8 px on inputs and buttons, full on chips. Three values, used by role.
- Photo tiles are 3:4 portrait, image fitted inside with padding so garments never touch the edge.
- A piece without a photo is drawn: its kind of garment, filled with its own colour, with the seams in whichever of `on-light` and `on-ink` shows on it and a `line-strong` outline, so white and navy both show on `tile` in either theme (D80). The drawings are in `packages/tokens/src/garments.ts`, one set for the website and the apps. A category someone added themselves is drawn by its slot, and a kind with no drawing is a plain block of its colour.
- Hit targets at least 44 px.
- Grid: 2 columns on phones, 3 at 640 px, 4 at 1024 px, 5 or 6 at 1440 px.

## The app icon

A white shirt on denim, chosen by the owner on 2026-12-30. The drawing is `apps/web/app/icon.svg`: a 32-unit square with the shirt in the middle. The app's images in `apps/mobile/assets/` are the same shirt:

| Image | Drawing |
|---|---|
| `icon.png` | White on denim to the edges, with no transparency: the phones round the corners themselves |
| `android-icon-foreground.png`, `android-icon-monochrome.png` | White on nothing, in a 48-unit square, because Android crops the outer third. The second is for themed icons |
| `notification-icon.png` | White on nothing, in a 22-unit square, so it's readable at 24 dp |
| `splash-icon.png`, `splash-icon-dark.png` | Denim, and dark mode's denim, on nothing, in a 24-unit square. The page colour of each theme is behind it |

## The signature: the outfit board

One element carries the personality. An outfit is shown as a **flat-lay board**: its items arranged on one `tile` the way they would be laid out on a bed.

```
+-------------------------------+
|   [ top ]        [ layer ]    |
|                               |
|   [ bottom ]     [ watch ]    |
|                  [ belt  ]    |
|   [ shoes ]      [ bag   ]    |
+-------------------------------+
  ■ ■ ■ □   Smart casual, for college
  Navy and beige are an easy pair; you haven't worn the loafers in 12 days.
```

- Positions are fixed by slot, so every outfit reads the same way at a glance.
- Under the board, a **swatch strip**: small squares of the outfit's actual colours.
- Then the occasion and the reason, in plain text.
- When a new suggestion appears, the pieces settle into place in a quick stagger (about 40 ms apart). This is the only non-triggered animation in the app, and it is skipped when the user prefers reduced motion.

Everything around the board stays plain so the board stands out.

## Components for M1

Button (primary, secondary, quiet, destructive; with loading state), text input, select, checkbox, radio, switch, chip (filter and removable), tabs, card, photo tile, dialog, bottom sheet (phone), toast, tooltip, skeleton, empty state, error state, pagination or "load more", avatar menu.

Each component needs: default, hover, focus-visible, active, disabled, loading (where relevant), and error (where relevant) states, all visible on `/styleguide`.

## Navigation

- **Desktop:** left sidebar with Home, Wardrobe, Outfits, My Week, Shopping, Insights, Style Guide, Stylist; Settings in the avatar menu.
- **Phone:** bottom tab bar with Home, Wardrobe, Outfits, My Week, and More; a floating add button above it.
- Show a destination only once its page exists. M1 ships with Home and Settings only.

## Patterns borrowed from shopping apps

- Sticky filter bar with chips; filters open in a left rail on desktop and a bottom sheet on phones.
- Active filters shown as removable chips with a "Clear all".
- Sort menu at the top right of any grid.
- Result count next to the page title.
- Search with instant results.
- Colour filters as swatches, not words.
- Photo first, text second, on every card.

## Writing

- Plain verbs. Buttons say what happens: "Add item", "Save outfit", "Mark as worn".
- The same action keeps the same name everywhere. "Save outfit" produces "Outfit saved".
- Empty states tell the user what to do next: "Your wardrobe is empty. Add your first item. A photo and a colour are enough."
- Errors say what went wrong and what to do: "That file is 14 MB. Photos can be up to 8 MB."
- No exclamation marks, no apologies, no jokes in errors.
- Never comment on the user's body, budget, or how much they own.

## Accessibility floor

- Every interactive element reachable and usable by keyboard, with a visible denim focus ring.
- Every image has alt text built from the item's name, colour, and category.
- Form fields have visible labels; errors are tied to their fields.
- Colour is never the only signal.
- `prefers-reduced-motion` respected.
- Every gesture has a plain equivalent (M10b): dragging a piece onto the board does what pressing it does; swiping a suggestion sends what Like and Dislike send; both work by keyboard.
- Swipes respond to touch and pen only, never a mouse, and need a clear sideways move (96 px, more sideways than down), so scrolling never rates anything. With reduced motion the card doesn't follow the finger; the swipe still counts.
- Anything that can't be put back easily (archiving, skipping, deleting a conversation) shows a toast with Undo instead of a confirmation, where undo is honest; a deletion waits until the toast closes.
- Tested at 200% zoom and 375 px width.
