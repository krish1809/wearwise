/**
 * Drawings of clothes, for a piece without a photo (docs/DESIGN_SYSTEM.md): one set for the
 * website and the phone apps. Each is drawn in a 100-unit square and filled with the piece's own
 * colour, so it says what the piece is and nothing about its cut or details.
 *
 * Plain data and maths only, like the tokens.
 */

import { light } from "./index";

export const DRAWING_SIZE = 100;

/** The piece's own category and slot, as the API names them. */
export type GarmentKind = {
  category_id?: string | null;
  slot?: string | null;
};

export type GarmentDrawing = {
  /** Thin parts (straps, chains, frames), stroked in the piece's colour under the body. */
  cord?: { d: string; width: number };
  /** The outline, filled with the piece's colour. */
  body?: string;
  /** Seams, buttons, and folds, in a line that shows on the colour. */
  lines?: string;
};

const LONG_SLEEVES =
  "L75 17 C81 20 83 26 84 32 L93 80 L81 83 L74 46 L74 88 L26 88 L26 46 L19 83 L7 80 L16 32 C17 26 19 20 25 17 Z";
const LONG = `M38 12 C42 18 58 18 62 12 ${LONG_SLEEVES}`;
const OPEN_LONG = `M38 12 L50 42 L62 12 ${LONG_SLEEVES}`;
const CUFFS = "M8.4 73 L20.8 76 M91.6 73 L79.2 76";
const COLLAR = "M38 12 L40 27 L50 19 L60 27 L62 12";
const BUTTONS = "M53 32 h.01 M53 45 h.01 M53 58 h.01 M53 71 h.01";
const TEE =
  "M38 14 C42 20 58 20 62 14 L76 19 L93 38 L81 48 L74 41 L74 88 L26 88 L26 41 L19 48 L7 38 L24 19 Z";
const KURTA =
  "M40 7 L60 7 L74 12 C79 15 81 20 82 26 L90 62 L79 65 L72 38 L76 95 L24 95 L28 38 L21 65 L10 62 L18 26 C19 20 21 15 26 12 Z";
const TROUSERS = "M32 6 L68 6 L74 94 L55 94 L50 36 L45 94 L26 94 L32 6 Z";
const WAIST = "M31.5 13 L68.5 13 M50 13 L50 36";
const HOODED = `M37 18 C33 5 44 3 50 3 C56 3 67 5 63 18 ${LONG_SLEEVES}`;
const HOOD = "M37 18 C40 28 60 28 63 18 C60 9 40 9 37 18";
const SOLE =
  "M8 70 C30 75 60 69 91 69 C96 73 94 80 88 80 L14 80 C7 80 5 75 8 70 Z";

const DRAWINGS = {
  tee: { body: TEE, lines: "M34 15.5 C40 26 60 26 66 15.5" },
  polo: {
    body: TEE,
    lines:
      "M38 14 L40 28 L50 20 L60 28 L62 14 M50 20 L50 42 M53 32 h.01 M53 38 h.01",
  },
  shirt: { body: LONG, lines: `${COLLAR} M50 19 L50 88 ${BUTTONS} ${CUFFS}` },
  casualShirt: {
    body: LONG,
    lines: `${COLLAR} M50 19 L50 88 ${BUTTONS} ${CUFFS} M58 40 L69 40 L69 51 L63.5 54 L58 51 Z`,
  },
  henley: {
    body: LONG,
    lines: `M34 13.5 C40 24 60 24 66 13.5 M50 21 L50 42 M53 28 h.01 M53 35 h.01 ${CUFFS}`,
  },
  blouse: {
    body: "M40 12 L50 28 L60 12 L73 16 C87 20 93 36 90 52 L77 54 L73 42 L70 62 C72 72 74 80 75 88 L25 88 C26 80 28 72 30 62 L27 42 L23 54 L10 52 C7 36 13 20 27 16 Z",
    lines: "M30 62 C40 65 60 65 70 62 M10.5 46 L24 48 M89.5 46 L76 48",
  },
  cropTop: {
    body: "M37 22 C41 32 59 32 63 22 L77 27 L92 46 L80 55 L73 48 L73 74 L27 74 L27 48 L20 55 L8 46 L23 27 Z",
    lines: "M27 68 L73 68",
  },
  tank: {
    body: "M32 10 L40 10 C40 30 60 30 60 10 L68 10 C68 26 70 34 76 40 L76 90 L24 90 L24 40 C30 34 32 26 32 10 Z",
    lines: "M24 84 L76 84",
  },
  camisole: {
    cord: { d: "M31 35 L35 10 M69 35 L65 10", width: 2 },
    body: "M28 34 C36 30 42 37 50 41 C58 37 64 30 72 34 L77 88 L23 88 Z",
    lines: "M29.5 40 C37 37 43 43 50 47 C57 43 63 37 70.5 40",
  },
  turtleneck: {
    body: `M40 5 L60 5 L61 14 ${LONG_SLEEVES.replace(" Z", " L39 14 Z")}`,
    lines: `M39 14 C44 18 56 18 61 14 ${CUFFS} M26 82 L74 82`,
  },
  sweater: {
    body: LONG,
    lines: `M34 13.5 C40 24 60 24 66 13.5 ${CUFFS} M26 82 L74 82`,
  },
  hoodie: {
    body: HOODED,
    lines: `${HOOD} M46 26 L46 38 M54 26 L54 38 M35 80 L40 62 L60 62 L65 80 ${CUFFS} M26 82 L74 82`,
  },
  kurta: {
    body: KURTA,
    lines:
      "M40 7 C43 13 57 13 60 7 M50 12 L50 42 M53 20 h.01 M53 28 h.01 M53 36 h.01 M31 95 L31 76 M69 95 L69 76",
  },
  tunic: {
    body: KURTA,
    lines:
      "M40 7 L50 28 L60 7 M31 95 L31 76 M69 95 L69 76 M12 55 L22 58 M88 55 L78 58",
  },
  sherwani: {
    body: KURTA,
    lines:
      "M40 7 C43 13 57 13 60 7 M50 12 L50 95 M53 20 h.01 M53 29 h.01 M53 38 h.01 M53 47 h.01 M53 56 h.01 M60 32 L67 32",
  },
  sareeBlouse: {
    body: "M33 22 C36 46 64 46 67 22 L78 27 L90 48 L78 55 L73 48 L70 74 C58 78 42 78 30 74 L27 48 L22 55 L10 48 L22 27 Z",
    lines: "M13 44 L25 51 M87 44 L75 51 M40 74 L42 56 M60 74 L58 56",
  },

  trousers: { body: TROUSERS, lines: `${WAIST} M37 13 L33 26 M63 13 L67 26` },
  formalTrousers: {
    body: TROUSERS,
    lines: `${WAIST} M40 20 L35.5 94 M60 20 L64.5 94`,
  },
  jeans: {
    body: TROUSERS,
    lines: `${WAIST} M31 24 C38 25 42 21 42 13 M69 24 C62 25 58 21 58 13 M26.5 88 L45.5 88 M73.5 88 L54.5 88`,
  },
  cargo: {
    body: TROUSERS,
    lines: `${WAIST} M29 48 L41 48 L40 64 L28 64 M28.8 53 L40.8 53 M71 48 L59 48 L60 64 L72 64 M71.2 53 L59.2 53`,
  },
  wide: {
    body: "M34 6 L66 6 L85 94 L53 94 L50 38 L47 94 L15 94 Z",
    lines: "M32.5 13 L67.5 13 M50 13 L50 38 M40 13 L31 94 M60 13 L69 94",
  },
  joggers: {
    body: "M31 6 L69 6 C74 34 71 62 68 94 L55 94 L50 38 L45 94 L32 94 C29 62 26 34 31 6 Z",
    lines:
      "M30 14 L70 14 M47 14 L46 26 M53 14 L54 26 M31.4 87 L45.6 87 M68.6 87 L54.4 87",
  },
  trackPants: {
    body: TROUSERS,
    lines: "M31.5 13 L68.5 13 M50 13 L50 36 M36 13 L31 94 M64 13 L69 94",
  },
  shorts: {
    body: "M29 22 L71 22 L80 78 L54 78 L50 52 L46 78 L20 78 Z",
    lines: "M28 30 L72 30 M50 30 L50 52 M35 30 L30 43 M65 30 L70 43",
  },
  leggings: {
    body: "M36 6 L64 6 C70 32 65 62 62 94 L53 94 L50 38 L47 94 L38 94 C35 62 30 32 36 6 Z",
    lines: "M34.8 14 L65.2 14",
  },
  skirt: {
    body: "M34 14 L66 14 L84 82 C62 88 38 88 16 82 Z",
    lines: "M32 22 L68 22 M42 22 L35 85 M50 22 L50 86 M58 22 L65 85",
  },
  longSkirt: {
    body: "M38 7 L62 7 C68 40 82 68 93 88 C66 95 34 95 7 88 C18 68 32 40 38 7 Z",
    lines:
      "M37 14 L63 14 M12 79 C36 86 64 86 88 79 M43 14 L29 83 M50 14 L50 84 M57 14 L71 83",
  },
  dhoti: {
    body: "M31 8 L69 8 C77 38 76 68 66 92 L55 92 C55 72 53 56 50 46 C47 56 45 72 45 92 L34 92 C24 68 23 38 31 8 Z",
    lines:
      "M30 15 L70 15 M50 15 L50 46 M46 15 C44 34 38 50 27 60 M54 15 C56 34 62 50 73 60 M48 15 C47 40 42 62 34 78 M52 15 C53 40 58 62 66 78",
  },

  dress: {
    body: "M31 6 L38 6 C40 24 60 24 62 6 L69 6 C68 20 71 28 67 42 L85 90 C62 95 38 95 15 90 L33 42 C29 28 32 20 31 6 Z",
    lines: "M33 42 C41 45 59 45 67 42 M42 46 L34 92 M58 46 L66 92",
  },
  gown: {
    body: "M39 6 C42 16 58 16 61 6 L73 11 L87 55 L78 58 L67 32 L66 42 L91 91 C64 97 36 97 9 91 L34 42 L33 32 L22 58 L13 55 L27 11 Z",
    lines:
      "M34 42 C42 45 58 45 66 42 M14 82 C38 88 62 88 86 82 M43 46 L31 85 M50 46 L50 86 M57 46 L69 85",
  },
  jumpsuit: {
    body: "M33 5 L40 5 C41 21 59 21 60 5 L67 5 C67 16 69 22 71 26 L67 46 L75 95 L55 95 L50 62 L45 95 L25 95 L33 46 L29 26 C31 22 33 16 33 5 Z",
    lines: "M33 46 L67 46 M50 46 L50 62",
  },
  romper: {
    body: "M33 12 L40 12 C41 28 59 28 60 12 L67 12 C67 23 69 29 71 33 L67 53 L77 84 L54 84 L50 70 L46 84 L23 84 L33 53 L29 33 C31 29 33 23 33 12 Z",
    lines: "M33 53 L67 53 M50 53 L50 70",
  },
  set: {
    body: "M27 6 C30 10 38 10 41 6 L50 10 L60 34 L52 37 L48 28 L49 56 L19 56 L20 28 L16 37 L8 34 L18 10 Z M62 40 L88 40 L93 95 L80 95 L75 60 L70 95 L57 95 Z",
    lines: "M34 9 L34 56 M61.5 46 L88.5 46 M75 46 L75 60",
  },
  saree: {
    body: "M56 5 L70 8 C71 24 66 34 67 42 L83 91 C60 96 40 96 17 91 L33 42 C42 34 52 22 56 5 Z",
    lines:
      "M34 41 C48 42 62 30 70 11 M20 83 C40 88 60 88 80 83 M45 45 L39 86 M50 44 L49 87 M55 42 L59 86",
  },

  cardigan: {
    body: OPEN_LONG,
    lines: `M50 42 L50 88 M53 50 h.01 M53 60 h.01 M53 70 h.01 ${CUFFS} M26 82 L74 82`,
  },
  blazer: {
    body: OPEN_LONG,
    lines:
      "M38 12 L32 27 L39 31 L50 54 L61 31 L68 27 L62 12 M50 54 L50 88 M53 60 h.01 M53 69 h.01 M31 66 L42 66 M58 66 L69 66",
  },
  jacket: {
    body: LONG,
    lines: `M38 12 L41 24 L50 18 L59 24 L62 12 M50 18 L50 88 M33 58 L38 72 M67 58 L62 72 ${CUFFS} M26 82 L74 82`,
  },
  denimJacket: {
    body: LONG,
    lines: `${COLLAR} M50 19 L50 88 ${BUTTONS} M31 36 L44 36 L44 42 L37.5 45 L31 42 Z M56 36 L69 36 L69 42 L62.5 45 L56 42 Z M35 45 L37 80 M65 45 L63 80 ${CUFFS} M26 80 L74 80`,
  },
  leatherJacket: {
    body: LONG,
    lines: `M38 12 L33 27 L45 30 L56 34 L64 25 L62 12 M56 34 L46 88 M32 60 L38 70 M68 58 L61 68 ${CUFFS} M26 82 L74 82`,
  },
  overshirt: {
    body: LONG,
    lines: `${COLLAR} M50 19 L50 88 ${BUTTONS} M31 38 L44 38 L44 52 L31 52 Z M56 38 L69 38 L69 52 L56 52 Z ${CUFFS}`,
  },
  coat: {
    body: "M39 6 L50 32 L61 6 L73 10 C79 13 81 18 82 24 L89 66 L78 68 L73 38 L77 96 L23 96 L27 38 L22 68 L11 66 L18 24 C19 18 21 13 27 10 Z",
    lines:
      "M39 6 L33 21 L40 25 L50 44 L60 25 L67 21 L61 6 M50 44 L50 96 M54 50 h.01 M54 61 h.01 M54 72 h.01 M30 66 L42 66 M58 66 L70 66",
  },
  puffer: {
    body: "M39 7 L61 7 L62 15 C80 15 84 24 86 32 C93 46 95 62 94 80 L81 82 L76 50 L77 88 L23 88 L24 50 L19 82 L6 80 C5 62 7 46 14 32 C16 24 20 15 38 15 Z",
    lines:
      "M38 15 L62 15 M50 7 L50 88 M25 31 L75 31 M24 45 L76 45 M24 60 L76 60 M23.5 74 L76.5 74 M10 52 L20 54 M7 66 L18 68 M90 52 L80 54 M93 66 L82 68",
  },
  rainJacket: {
    body: HOODED,
    lines: `${HOOD} M50 25 L50 88 M32 62 L43 62 M57 62 L68 62 ${CUFFS}`,
  },
  waistcoat: {
    body: "M35 10 L50 44 L65 10 L73 13 C70 25 74 33 79 37 L79 82 L62 92 L50 82 L38 92 L21 82 L21 37 C26 33 30 25 27 13 Z",
    lines:
      "M50 44 L50 82 M53 51 h.01 M53 60 h.01 M53 69 h.01 M28 66 L40 68 M72 66 L60 68",
  },
  nehruJacket: {
    body: "M39 8 L61 8 L73 13 C70 25 74 33 79 37 L79 90 L21 90 L21 37 C26 33 30 25 27 13 Z",
    lines:
      "M37 15 C43 20 57 20 63 15 M50 18 L50 90 M53 28 h.01 M53 40 h.01 M53 52 h.01 M53 64 h.01 M60 38 L70 38 M28 68 L40 68 M60 68 L72 68",
  },

  sneaker: {
    body: "M9 40 C16 45 25 43 31 36 L39 33 L56 51 C68 57 86 56 93 68 L93 78 L9 78 Z",
    lines:
      "M9 70 L93 70 M39 44 L47 36 M45 50 L52 43 M51 56 L58 50 M75 56 C72 60 72 65 74 70 M9 54 L22 54",
  },
  sportsShoe: {
    body: "M8 38 C16 45 25 42 31 34 L39 31 L57 51 C70 56 88 55 95 65 C96 72 93 77 88 78 L14 80 C8 78 6 70 8 38 Z",
    lines:
      "M8 68 C30 74 50 64 95 68 M39 42 L47 35 M45 49 L52 42 M51 55 L58 49 M20 66 L38 50 M30 67 L45 54",
  },
  loafer: {
    body: "M9 46 C18 44 28 49 38 46 L49 42 C58 51 68 54 79 56 C89 59 93 64 93 73 L32 73 L32 79 L9 79 Z",
    lines: "M9 71 L93 71 M41 57 L58 49 M47 65 L68 53 M41 57 C40 62 43 65 47 65",
  },
  formalShoe: {
    body: "M9 44 C18 48 28 44 37 38 L55 51 C66 55 80 54 89 60 C93 64 94 68 94 73 L32 73 L32 79 L9 79 Z",
    lines:
      "M9 71 L94 71 M38 48 L45 43 M43 53 L51 48 M48 58 L56 52 M76 55 C72 60 72 66 74 71 M28 44 C30 54 34 62 42 71",
  },
  boot: {
    body: "M20 10 L54 10 L54 46 C62 56 84 54 92 68 L92 82 L44 82 L44 88 L18 88 C16 60 20 40 20 10 Z",
    lines: "M18 80 L92 80 M30 10 L31 34 C34 44 40 44 43 34 L44 10",
  },
  sandal: {
    cord: {
      d: "M14 70 C10 38 40 38 45 71 M57 70 C64 51 82 53 88 69",
      width: 5,
    },
    body: SOLE,
  },
  slide: {
    body: `M46 71 C50 44 80 46 89 69 Z ${SOLE}`,
    lines: "M53 58 C62 53 73 54 81 58",
  },
  heel: {
    body: "M10 32 C16 42 24 44 32 43 C44 48 56 66 74 69 C87 69 95 73 95 80 L62 80 C46 78 36 66 26 60 L22 82 L17 82 L14 58 C10 50 8 42 10 32 Z",
    lines: "M26 60 C38 62 48 74 66 75 L94 75",
  },
  flat: {
    body: "M8 50 C16 62 40 65 55 56 C70 55 92 60 93 76 L10 77 C7 68 7 60 8 50 Z",
    lines: "M8 72 L93 72 M60 60 L70 66 L70 57 L60 63 Z",
  },
  jutti: {
    body: "M8 50 C16 62 36 63 50 54 C64 56 76 65 84 61 C89 57 87 51 82 52 C90 42 100 54 95 66 C91 75 82 77 70 77 L10 77 C7 69 7 60 8 50 Z",
    lines:
      "M8 72 L82 73 M52 60 C58 60 66 64 72 68 M56 66 h.01 M62 69 h.01 M49 64 h.01",
  },

  backpack: {
    cord: { d: "M41 24 C41 6 59 6 59 24", width: 3 },
    body: "M25 38 C25 17 75 17 75 38 L77 84 C77 90 73 92 69 92 L31 92 C27 92 23 90 23 84 Z",
    lines:
      "M25 46 C40 50 60 50 75 46 M33 62 L67 62 L67 84 L33 84 Z M33 69 L67 69",
  },
  slingBag: {
    cord: { d: "M19 52 C19 2 81 2 81 52", width: 3 },
    body: "M18 46 L82 46 C85 46 86 48 86 50 L83 82 C83 86 80 88 77 88 L23 88 C20 88 17 86 17 82 L14 50 C14 48 15 46 18 46 Z",
    lines: "M14.5 50 C20 70 80 70 85.5 50 M50 62 L50 70",
  },
  tote: {
    cord: { d: "M34 40 C34 4 66 4 66 40", width: 3 },
    body: "M17 36 L83 36 L89 90 L11 90 Z",
    lines: "M16 44 L84 44 M34 36 L34 50 M66 36 L66 50",
  },
  clutch: {
    body: "M12 30 L88 30 C90 30 92 32 92 34 L92 70 C92 72 90 74 88 74 L12 74 C10 74 8 72 8 70 L8 34 C8 32 10 30 12 30 Z",
    lines: "M9 32 L50 57 L91 32 M50 57 h.01",
  },
  laptopBag: {
    cord: { d: "M37 30 L37 16 L63 16 L63 30", width: 3.5 },
    body: "M12 28 L88 28 C90 28 92 30 92 32 L92 80 C92 82 90 84 88 84 L12 84 C10 84 8 82 8 80 L8 32 C8 30 10 28 12 28 Z",
    lines:
      "M8 54 L92 54 M28 28 L28 62 M72 28 L72 62 M24 62 L32 62 M68 62 L76 62",
  },

  belt: {
    cord: { d: "M9 37 L27 37 L27 63 L9 63 Z", width: 3 },
    body: "M18 43 L87 43 L94 50 L87 57 L18 57 Z",
    lines:
      "M34 43 L34 57 M39 43 L39 57 M64 50 h.01 M71 50 h.01 M78 50 h.01 M18 50 L27 50",
  },
  watch: {
    body: "M38 34 L40 5 L60 5 L62 34 M62 66 L60 95 L40 95 L38 66 M50 29 A21 21 0 1 1 49.9 29 Z",
    lines: "M50 34 A16 16 0 1 1 49.9 34 Z M50 40 L50 50 L57 54 M71 50 L74 50",
  },
  sunglasses: {
    cord: {
      d: "M44 46 C47 41 53 41 56 46 M10 44 L6 38 M90 44 L94 38",
      width: 3,
    },
    body: "M10 40 L44 40 C46 56 40 66 28 66 C15 66 9 56 10 40 Z M56 40 L90 40 C91 56 85 66 72 66 C60 66 54 56 56 40 Z",
    lines: "M18 47 L25 47 M64 47 L71 47",
  },
  spectacles: {
    cord: {
      d: "M10 40 L44 40 C46 56 40 66 28 66 C15 66 9 56 10 40 Z M56 40 L90 40 C91 56 85 66 72 66 C60 66 54 56 56 40 Z M44 46 C47 41 53 41 56 46 M10 44 L6 38 M90 44 L94 38",
      width: 3,
    },
  },
  cap: {
    body: "M14 62 C12 34 32 22 48 22 C66 22 76 38 76 56 C90 58 98 66 96 73 C76 64 44 62 14 68 Z",
    lines: "M14 62 C36 55 56 54 76 56 M48 22 C38 30 34 44 34 57 M48 22 h.01",
  },
  beanie: {
    body: "M20 62 C20 28 34 18 50 18 C66 18 80 28 80 62 L82 64 L82 82 L18 82 L18 64 Z",
    lines:
      "M20 63 L80 63 M30 63 L30 82 M40 63 L40 82 M50 63 L50 82 M60 63 L60 82 M70 63 L70 82",
  },
  scarf: {
    body: "M26 22 C30 6 70 6 74 22 C76 32 68 37 62 38 L68 92 L47 92 L45 40 C34 39 24 32 26 22 Z",
    lines:
      "M34 22 C40 30 60 30 66 22 M45 40 C50 41 57 40 62 38 M47 84 L67 84 M52 84 L52 92 M57.5 84 L57.5 92 M63 84 L63 92",
  },
  dupatta: {
    body: "M24 10 C40 5 60 15 76 10 L82 90 C62 95 38 85 18 90 Z",
    lines:
      "M36 9 L32 88 M50 10.5 L50 90 M64 12 L68 92 M19 80 C38 75 62 85 81 80",
  },
  tie: {
    body: "M42 6 L58 6 L60 19 L55 25 L64 78 L50 95 L36 78 L45 25 L40 19 Z",
    lines: "M45 25 L55 25 M42.5 40 L58 50 M40 56 L61 69",
  },
  necklace: {
    cord: { d: "M22 12 C22 48 38 62 50 66 C62 62 78 48 78 12", width: 2.5 },
    body: "M50 66 C58 74 58 86 50 88 C42 86 42 74 50 66 Z",
  },
  earrings: {
    cord: {
      d: "M30 38 L30 26 C30 18 38 18 38 26 M70 38 L70 26 C70 18 78 18 78 26",
      width: 2.5,
    },
    body: "M30 36 C42 52 42 72 30 74 C18 72 18 52 30 36 Z M70 36 C82 52 82 72 70 74 C58 72 58 52 70 36 Z",
    lines: "M30 52 L30 62 M70 52 L70 62",
  },
  bracelet: {
    cord: {
      d: "M50 30 C76 30 88 40 88 50 C88 62 72 70 50 70 C28 70 12 62 12 50 C12 40 24 30 50 30 Z",
      width: 7,
    },
  },
  ring: {
    cord: { d: "M50 38 A24 24 0 1 1 49.9 38 Z", width: 6 },
    body: "M40 14 L60 14 L68 24 L50 42 L32 24 Z",
    lines: "M32 24 L68 24 M43 24 L50 42 L57 24",
  },
  bow: {
    body: "M44 42 C34 28 20 24 12 28 C9 42 9 58 12 72 C20 76 34 72 44 58 M56 42 C66 28 80 24 88 28 C91 42 91 58 88 72 C80 76 66 72 56 58 M43 40 L57 40 L57 60 L43 60 Z",
    lines: "M41 47 L26 42 M41 53 L26 58 M59 47 L74 42 M59 53 L74 58",
  },
  pocketSquare: {
    body: "M20 86 L20 46 L33 22 L45 42 L54 14 L66 40 L80 26 L80 86 Z",
    lines: "M20 60 L80 60 M33 22 L38 60 M54 14 L52 60 M80 26 L66 60",
  },
  cufflinks: {
    body: "M14 34 L42 34 L42 62 L14 62 Z M58 34 L86 34 L86 62 L58 62 Z",
    lines: "M20 40 L36 40 L36 56 L20 56 Z M64 40 L80 40 L80 56 L64 56 Z",
  },
  wallet: {
    body: "M14 26 L86 26 C88 26 90 28 90 30 L90 74 C90 76 88 78 86 78 L14 78 C12 78 10 76 10 74 L10 30 C10 28 12 26 14 26 Z",
    lines: "M10 36 L90 36 M90 46 L70 46 C64 46 64 60 70 60 L90 60 M73 53 h.01",
  },
  socks: {
    body: "M34 6 L60 6 L60 50 C66 58 84 62 86 76 C86 90 70 92 60 88 L40 74 C34 69 34 60 34 50 Z",
    lines: "M34 15 L60 15 M34 56 C42 54 48 60 46 77 M74 62 C68 68 67 80 70 90",
  },
  bottle: {
    body: "M42 10 L58 10 L58 26 L54 26 L54 34 L72 34 C75 34 77 36 77 39 L77 85 C77 88 75 90 72 90 L28 90 C25 90 23 88 23 85 L23 39 C23 36 25 34 28 34 L46 34 L46 26 L42 26 Z",
    lines: "M46 34 L54 34 M42 26 L58 26 M35 54 L65 54 L65 74 L35 74 Z",
  },
  can: {
    body: "M38 8 L62 8 L64 26 C68 28 69 32 69 36 L69 88 C69 91 67 92 65 92 L35 92 C33 92 31 91 31 88 L31 36 C31 32 32 28 36 26 Z",
    lines: "M36 26 L64 26 M31 44 L69 44 M31 74 L69 74",
  },
} satisfies Record<string, GarmentDrawing>;

export type DrawingName = keyof typeof DRAWINGS;

/** The drawing for each category in seed/taxonomy.json; garments.test.ts fails if one is missing. */
const BY_CATEGORY: Record<string, DrawingName> = {
  tshirt: "tee",
  polo: "polo",
  casual_shirt: "casualShirt",
  formal_shirt: "shirt",
  henley: "henley",
  blouse: "blouse",
  crop_top: "cropTop",
  tank_top: "tank",
  camisole: "camisole",
  tunic: "tunic",
  turtleneck: "turtleneck",
  sweater: "sweater",
  sweatshirt: "sweater",
  hoodie: "hoodie",
  activewear_top: "tee",
  jeans: "jeans",
  chinos: "trousers",
  formal_trousers: "formalTrousers",
  casual_trousers: "trousers",
  cargo_pants: "cargo",
  wide_leg_pants: "wide",
  joggers: "joggers",
  track_pants: "trackPants",
  shorts: "shorts",
  leggings: "leggings",
  skirt: "skirt",
  palazzo: "wide",
  dress: "dress",
  jumpsuit: "jumpsuit",
  romper: "romper",
  co_ord_set: "set",
  cardigan: "cardigan",
  blazer: "blazer",
  casual_jacket: "jacket",
  denim_jacket: "denimJacket",
  leather_jacket: "leatherJacket",
  overshirt: "overshirt",
  coat: "coat",
  puffer_jacket: "puffer",
  rain_jacket: "rainJacket",
  waistcoat: "waistcoat",
  shrug: "cardigan",
  kurta: "kurta",
  kurti: "kurta",
  sherwani: "sherwani",
  saree_blouse: "sareeBlouse",
  ethnic_bottom: "joggers",
  dhoti: "dhoti",
  lehenga_skirt: "longSkirt",
  saree: "saree",
  anarkali_gown: "gown",
  suit_set: "set",
  nehru_jacket: "nehruJacket",
  sneakers: "sneaker",
  sports_shoes: "sportsShoe",
  loafers: "loafer",
  formal_shoes: "formalShoe",
  boots: "boot",
  sandals: "sandal",
  slides: "slide",
  heels: "heel",
  flats: "flat",
  juttis: "jutti",
  backpack: "backpack",
  sling_bag: "slingBag",
  tote_handbag: "tote",
  clutch: "clutch",
  laptop_bag: "laptopBag",
  belt: "belt",
  watch: "watch",
  sunglasses: "sunglasses",
  spectacles: "spectacles",
  cap: "cap",
  hat_beanie: "beanie",
  scarf_stole: "scarf",
  dupatta: "dupatta",
  tie: "tie",
  necklace_chain: "necklace",
  earrings: "earrings",
  bracelet_bangle: "bracelet",
  ring: "ring",
  hair_accessory: "bow",
  pocket_square: "pocketSquare",
  cufflinks: "cufflinks",
  wallet: "wallet",
  socks: "socks",
  perfume: "bottle",
  deodorant: "can",
  grooming_item: "can",
};

/** For a category someone added themselves: the plainest drawing that fits its slot. */
const BY_SLOT: Record<string, DrawingName> = {
  top: "tee",
  bottom: "trousers",
  one_piece: "dress",
  layer: "jacket",
  footwear: "sneaker",
  bag: "tote",
  belt: "belt",
  watch: "watch",
  eyewear: "spectacles",
  headwear: "cap",
  neckwear: "scarf",
  jewellery: "necklace",
  socks: "socks",
  fragrance: "bottle",
  grooming: "can",
};

/** The drawing for a piece, or null when neither its category nor its slot has one. */
export function garmentDrawing(
  kind: GarmentKind | null | undefined,
): GarmentDrawing | null {
  const name =
    BY_CATEGORY[kind?.category_id ?? ""] ?? BY_SLOT[kind?.slot ?? ""];
  return name ? DRAWINGS[name] : null;
}

/** The colour of the seams: dark on a light piece, light on a dark one. */
export function seamColor(hex: string): string {
  const value = parseInt(hex.slice(1, 7), 16);
  const brightness =
    0.299 * (value >> 16) +
    0.587 * ((value >> 8) & 255) +
    0.114 * (value & 255);
  return brightness > 110 ? light["on-light"] : light["on-ink"];
}
