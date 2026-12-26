import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { createGestureController } from "react-native-gesture-handler/jest-utils";

import EditOutfit from "../../app/outfit/edit/[id]";
import NewOutfit from "../../app/outfit/new";
import Remix from "../../app/remix";
import { resetSession, startSession } from "../auth/session";
import { Button, toast } from "../components";
import { inside } from "../lib/measure";
import { useSaveProfile } from "../profile/profile";
import { json, network } from "../test/network";
import { makeProfile, REFERENCE } from "../test/profileData";
import { renderThemed } from "../test/render";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockFocused = true;
jest.mock("expo-router", () => ({
  useRouter: () => ({ ...mockRouter, canGoBack: () => true }),
  useLocalSearchParams: () => ({ id: "o1" }),
  useNavigation: () => ({ isFocused: () => mockFocused }),
}));

// Jest lays nothing out, so every view is said to be here: 100 to 300 across, 400 to 700 down.
jest.mock("../lib/measure", () => ({
  ...jest.requireActual("../lib/measure"),
  screenBox: async () => ({ x: 100, y: 400, width: 200, height: 300 }),
}));

function item(id: string, slot: string, display_name: string, status?: string) {
  return {
    id,
    display_name,
    category_id: slot,
    slot,
    color_primary: "navy",
    color_hex: null,
    status: status ?? "available",
    archived: false,
    photo: null,
  };
}
const SHIRT = item("shirt", "top", "Navy shirt");
const TEE = item("tee", "top", "White tee", "laundry");
const CHINOS = item("chinos", "bottom", "Olive chinos");
const LOAFERS = item("loafers", "footwear", "Brown loafers");
const WATCH = item("watch", "watch", "Steel watch");
const ALL = [SHIRT, TEE, CHINOS, LOAFERS, WATCH];

const CHECK = "POST /api/v1/outfits/check";
const CREATE = "POST /api/v1/outfits";
const SUGGEST = "POST /api/v1/outfits/suggest";
const REMIX = "POST /api/v1/outfits/remix";
const GOOD = {
  code: "formality.match",
  kind: "positive",
  text: "Every piece sits at the same level of dress.",
};

/** The API's check: a top, a bottom, and footwear make an outfit. */
function checked(body: unknown) {
  const ids = (body as { item_ids: string[] }).item_ids;
  const missing = ["top", "bottom", "footwear"].filter(
    (slot) => !ALL.some((x) => x.slot === slot && ids.includes(x.id)),
  );
  const complete = missing.length === 0;
  return json(200, {
    complete,
    template_name: "Top and bottom",
    optional_slots: ["layer", "belt", "watch", "fragrance"],
    message: complete ? null : `Still needed: ${missing.join(", ")}.`,
    score: complete ? 0.82 : null,
    good: complete ? true : null,
    reasons: complete ? [GOOD] : [],
  });
}

function api(overrides: Parameters<typeof network>[0] = {}) {
  return network({
    "GET /api/v1/reference": () => json(200, REFERENCE),
    "GET /api/v1/items": (_body, url) => {
      const query = new URLSearchParams(url.split("?")[1]);
      const items = ALL.filter(
        (x) =>
          x.slot === query.get("slot") &&
          x.display_name.toLowerCase().includes(query.get("q") ?? ""),
      );
      return json(200, { items, next_cursor: null, total: items.length });
    },
    [CHECK]: checked,
    [CREATE]: () => json(201, { id: "new" }),
    ...overrides,
  });
}

async function show(ui: ReactElement) {
  await startSession({ access_token: "access-1", refresh_token: "refresh-1" });
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  await renderThemed(
    <QueryClientProvider client={client}>
      <GestureHandlerRootView>{ui}</GestureHandlerRootView>
    </QueryClientProvider>,
  );
}

const button = (name: string | RegExp) => screen.findByRole("button", { name });
const press = async (name: string | RegExp) =>
  fireEvent.press(await button(name));

/** Press a piece in the row, after choosing which part of the outfit the row shows. */
async function add(slot: string, name: string) {
  await fireEvent.press(
    await screen.findByRole("togglebutton", { name: slot }),
  );
  await press(`Add: ${name}`);
}

async function buildOutfit() {
  await add("Top", "Navy shirt");
  await add("Bottom", "Olive chinos");
  await add("Footwear", "Brown loafers");
}

beforeEach(() => {
  resetSession();
  mockFocused = true;
  jest.clearAllMocks();
});

test("says what's still needed, then scores the whole outfit", async () => {
  api();
  await show(<NewOutfit />);
  expect(
    await screen.findByText("Start with a top or a one-piece."),
  ).toBeOnTheScreen();

  await add("Top", "Navy shirt");
  expect(
    await screen.findByText("Still needed: bottom, footwear."),
  ).toBeOnTheScreen();
  expect(screen.queryByLabelText("Outfit score")).toBeNull();
  await add("Bottom", "Olive chinos");
  await add("Footwear", "Brown loafers");

  expect(
    await screen.findByText("Ready to save: top and bottom."),
  ).toBeOnTheScreen();
  expect(screen.getByLabelText("Outfit score")).toHaveAccessibilityValue({
    min: 0,
    max: 100,
    now: 82,
  });
  expect(screen.getByText("A good outfit")).toBeOnTheScreen();
  expect(screen.getByText(GOOD.text)).toBeOnTheScreen();
});

test("saves the pieces with the details, and opens the outfit", async () => {
  const { bodies } = api();
  await show(<NewOutfit />);
  await buildOutfit();
  await fireEvent.changeText(
    screen.getByLabelText("Name (optional)"),
    " Friday ",
  );
  await press("Occasion (optional): None");
  await fireEvent.press(
    await screen.findByRole("radio", { name: "College / everyday" }),
  );
  await fireEvent(screen.getByLabelText("Favourite"), "valueChange", true);
  await press("Save outfit");

  await waitFor(() =>
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: "/outfit/[id]",
      params: { id: "new" },
    }),
  );
  expect(bodies(CREATE)).toEqual([
    {
      item_ids: ["shirt", "chinos", "loafers"],
      name: "Friday",
      occasion_id: "college",
      is_favorite: true,
    },
  ]);
  // The check knows the occasion too, since the score depends on it.
  expect(bodies(CHECK).at(-1)).toEqual({
    item_ids: ["chinos", "loafers", "shirt"],
    occasion_id: "college",
  });
});

test("an outfit the API refuses says why, and stays", async () => {
  api({
    [CREATE]: () =>
      json(422, {
        error: {
          code: "outfit_incomplete",
          message: "Still needed: footwear.",
        },
      }),
  });
  await show(<NewOutfit />);
  await add("Top", "Navy shirt");
  await press("Save outfit");
  expect(await screen.findByRole("alert")).toHaveAccessibleName(
    "Still needed: footwear.",
  );
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

/** Hold a piece in the row, carry it to a point on the screen, and let go there. */
async function carry(id: string, absoluteX: number, absoluteY: number) {
  const finger = createGestureController(`drag-${id}`);
  const at = {
    absoluteX,
    absoluteY,
    translationX: absoluteX - 50,
    translationY: absoluteY - 200,
  };
  await act(async () => {
    finger.begin();
    finger.activate({ absoluteX: 50, absoluteY: 200 });
  });
  expect(
    screen.getByTestId("carried-piece", { includeHiddenElements: true }),
  ).toBeTruthy();
  await act(async () => {
    finger.update(at);
    finger.end(at);
  });
  expect(
    screen.queryByTestId("carried-piece", { includeHiddenElements: true }),
  ).toBeNull();
}

test("a piece dragged onto the board is added, as pressing it does", async () => {
  const { bodies } = api();
  await show(<NewOutfit />);
  await button("Add: Navy shirt");

  // Let go beside the board: nothing changes.
  await carry("shirt", 200, 390);
  expect(await button("Add: Navy shirt")).toBeOnTheScreen();

  await carry("shirt", 200, 500);
  expect(await button("In the outfit: Navy shirt")).toBeOnTheScreen();
  await waitFor(() =>
    expect(bodies(CHECK).at(-1)).toEqual({
      item_ids: ["shirt"],
      occasion_id: null,
    }),
  );
});

test("a slow press that goes nowhere still adds the piece", async () => {
  api();
  await show(<NewOutfit />);
  await button("Add: Navy shirt");
  await carry("shirt", 53, 204);
  expect(await button("In the outfit: Navy shirt")).toBeOnTheScreen();
});

test("a check that fails says why, and can be asked again", async () => {
  let down = true;
  api({
    [CHECK]: (body) =>
      down
        ? json(500, { error: { code: "internal", message: "Down." } })
        : checked(body),
  });
  await show(<NewOutfit />);
  await add("Top", "Navy shirt");
  expect(
    await screen.findByText("Couldn't check this outfit. Down."),
  ).toBeOnTheScreen();
  down = false;
  await press("Check again");
  expect(await button("Add watch")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Check again" })).toBeNull();
});

test("doesn't say ready until these pieces have been checked", async () => {
  let release: () => void = () => undefined;
  let built = false;
  api({
    [CHECK]: async (body) => {
      if (built) await new Promise<void>((resolve) => (release = resolve));
      return checked(body);
    },
  });
  await show(<NewOutfit />);
  await buildOutfit();
  await screen.findByText("Ready to save: top and bottom.");
  built = true;
  await press("Take Olive chinos out");

  expect(await screen.findByText("Checking this outfit…")).toBeOnTheScreen();
  expect(screen.queryByText(/^Ready to save/)).toBeNull();
  await act(async () => release());
  expect(await screen.findByText("Still needed: bottom.")).toBeOnTheScreen();
});

test("a point is on the board only inside its edges", () => {
  const box = { x: 100, y: 400, width: 200, height: 300 };
  expect(inside(box, 100, 400)).toBe(true);
  expect(inside(box, 300, 700)).toBe(true);
  expect(inside(box, 99, 500)).toBe(false);
  expect(inside(box, 301, 500)).toBe(false);
  expect(inside(box, 200, 701)).toBe(false);
  expect(inside(null, 200, 500)).toBe(false);
});

test("the picker searches one slot, marks the laundry, and changes the piece", async () => {
  api();
  await show(<NewOutfit />);
  await add("Top", "Navy shirt");
  await press("Change top");
  expect(await button("White tee, In the laundry")).toBeOnTheScreen();

  await fireEvent.changeText(
    screen.getByLabelText("Search these items"),
    "zzz",
  );
  expect(
    await screen.findByText("Nothing matches. Try another word."),
  ).toBeOnTheScreen();
  await fireEvent.changeText(
    screen.getByLabelText("Search these items"),
    "tee",
  );
  await press("White tee, In the laundry");

  expect(await button("Take White tee out")).toBeOnTheScreen();
  expect(
    screen.queryByRole("button", { name: "Take Navy shirt out" }),
  ).toBeNull();
  await press("Take White tee out");
  expect(await button("Choose top")).toBeOnTheScreen();
});

test("offers only the finishing touches the outfit can take", async () => {
  api({
    [CHECK]: async (body) => {
      const found = await checked(body).json();
      return json(200, { ...found, optional_slots: ["watch"] });
    },
  });
  await show(<NewOutfit />);
  await press("Add watch");
  await press("Steel watch");

  expect(await button("Change watch")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Add watch" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Add belt" })).toBeNull();
});

const SUGGESTED = {
  suggestions: [
    {
      id: "sug-7",
      pieces: [SHIRT, CHINOS, LOAFERS].map((x) => ({
        slot: x.slot,
        core: true,
        item: x,
      })),
      reasons: [{ ...GOOD, text: "Quiet colours." }],
    },
  ],
  missing: [],
  note: null,
};
const SAVE = "POST /api/v1/suggestions/sug-7/save";

test("completes the outfit, and saves it as that suggestion", async () => {
  const { bodies } = api({
    [SUGGEST]: () => json(200, SUGGESTED),
    [SAVE]: () => json(201, { id: "from-suggestion" }),
  });
  await show(<NewOutfit />);
  expect(await button("Complete this outfit")).toBeDisabled();
  await add("Top", "Navy shirt");
  await press("Complete this outfit");
  expect(await screen.findByText("Quiet colours.")).toBeOnTheScreen();
  expect(bodies(SUGGEST)).toEqual([
    { occasion_id: null, anchor_item_ids: ["shirt"], count: 4 },
  ]);
  await press(/^Use /);
  expect(
    await screen.findByText("Ready to save: top and bottom."),
  ).toBeOnTheScreen();
  await press("Save outfit");

  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalled());
  expect(bodies(SAVE)).toEqual([
    { name: null, occasion_id: null, is_favorite: false },
  ]);
  expect(bodies(CREATE)).toEqual([]);
});

test("a suggestion changed after using it is saved as the person's own", async () => {
  const { bodies } = api({ [SUGGEST]: () => json(200, SUGGESTED) });
  await show(<NewOutfit />);
  await add("Top", "Navy shirt");
  await press("Complete this outfit");
  await press(/^Use /);
  await add("Top", "White tee");
  await press("Save outfit");

  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalled());
  expect(bodies(CREATE)).toEqual([
    expect.objectContaining({ item_ids: ["tee", "chinos", "loafers"] }),
  ]);
});

test("a used suggestion with its occasion changed is saved as the person's own", async () => {
  const { bodies } = api({
    [SUGGEST]: () => json(200, SUGGESTED),
    [SAVE]: () => json(201, { id: "from-suggestion" }),
  });
  await show(<NewOutfit />);
  await add("Top", "Navy shirt");
  await press("Occasion (optional): None");
  await fireEvent.press(
    await screen.findByRole("radio", { name: "College / everyday" }),
  );
  await press("Complete this outfit");
  await press(/^Use /);
  await press("Occasion (optional): College / everyday");
  await fireEvent.press(await screen.findByRole("radio", { name: "None" }));
  await press("Save outfit");

  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalled());
  expect(bodies(SAVE)).toEqual([]);
  expect(bodies(CREATE)).toEqual([
    expect.objectContaining({ occasion_id: null }),
  ]);
});

test("nothing to complete it with says so", async () => {
  api({
    [SUGGEST]: () =>
      json(200, { suggestions: [], missing: [{ text: "Add shoes." }] }),
  });
  await show(<NewOutfit />);
  await add("Top", "Navy shirt");
  await press("Complete this outfit");
  expect(await screen.findByLabelText("Add shoes.")).toBeOnTheScreen();
});

test("editing starts from the outfit, and names a deleted piece", async () => {
  const ONE = "/api/v1/outfits/o1";
  const saved = {
    id: "o1",
    name: "Friday",
    display_name: "Friday",
    occasion_id: "college",
    is_favorite: true,
    pieces: [
      { slot: "top", name: "Navy shirt", removed: false, item: SHIRT },
      { slot: "bottom", name: "Old jeans", removed: true, item: null },
      { slot: "footwear", name: "Loafers", removed: false, item: LOAFERS },
    ],
  };
  const { bodies } = api({
    [`GET ${ONE}`]: () => json(200, saved),
    [`PATCH ${ONE}`]: () => json(200, saved),
  });
  await show(<EditOutfit />);
  expect(await screen.findByText("Old jeans was deleted")).toBeOnTheScreen();
  await add("Bottom", "Olive chinos");
  expect(screen.queryByText("Old jeans was deleted")).toBeNull();
  await press("Save changes");

  await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
  expect(bodies(`PATCH ${ONE}`)).toEqual([
    {
      item_ids: expect.arrayContaining(["shirt", "chinos", "loafers"]),
      name: "Friday",
      occasion_id: "college",
      is_favorite: true,
    },
  ]);
  expect(toast.success).toHaveBeenCalledWith("Changes saved");
});

test("a save that ends after they left doesn't move them", async () => {
  const ONE = "/api/v1/outfits/o1";
  const saved = {
    id: "o1",
    name: "Friday",
    display_name: "Friday",
    occasion_id: "college",
    is_favorite: true,
    pieces: [
      { slot: "top", name: "Navy shirt", removed: false, item: SHIRT },
      { slot: "bottom", name: "Chinos", removed: false, item: CHINOS },
      { slot: "footwear", name: "Loafers", removed: false, item: LOAFERS },
    ],
  };
  api({
    [`GET ${ONE}`]: () => json(200, saved),
    [`PATCH ${ONE}`]: () => json(200, saved),
  });
  mockFocused = false;
  await show(<NewOutfit />);
  await buildOutfit();
  await press("Save outfit");
  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith("Outfit saved"),
  );
  await screen.unmount();

  await show(<EditOutfit />);
  await press("Save changes");
  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith("Changes saved"),
  );
  expect(mockRouter.replace).not.toHaveBeenCalled();
  expect(mockRouter.back).not.toHaveBeenCalled();
});

const remixed = (overrides = {}) => ({
  season: "summer",
  needs_occasions: false,
  total: 1,
  groups: [
    {
      occasion_id: "college",
      occasion_name: "College / everyday",
      count: 1,
      outfits: [{ items: [SHIRT, CHINOS] }],
    },
    {
      occasion_id: "office",
      occasion_name: "Office",
      count: 0,
      outfits: [],
    },
  ],
  ...overrides,
});

test("remix asks once two pieces are chosen, and saves what it finds", async () => {
  const { bodies } = api({ [REMIX]: () => json(200, remixed()) });
  await show(<Remix />);
  await add("Top", "Navy shirt");
  expect(screen.getByText(/^Choose at least two pieces/)).toBeOnTheScreen();
  expect(bodies(REMIX)).toEqual([]);
  await add("Bottom", "Olive chinos");

  expect(
    await screen.findByText("1 good outfit from 2 pieces, for summer weather."),
  ).toBeOnTheScreen();
  expect(bodies(REMIX)).toEqual([{ item_ids: ["chinos", "shirt"] }]);
  expect(screen.getByText(/^Nothing here/)).toBeOnTheScreen();

  await press("Save Navy shirt, Olive chinos");
  expect(await button("Saved Navy shirt, Olive chinos")).toBeDisabled();
  expect(bodies(CREATE)).toEqual([
    {
      item_ids: ["shirt", "chinos"],
      name: null,
      occasion_id: "college",
      is_favorite: false,
    },
  ]);
});

test("remix takes a piece out from the row or from the chosen ones", async () => {
  api({ [REMIX]: () => json(200, remixed()) });
  await show(<Remix />);
  await add("Top", "Navy shirt");
  await press("Chosen: Navy shirt");
  expect(await screen.findByText("Chosen (0 of 10)")).toBeOnTheScreen();
  await press("Add: Navy shirt");
  await press("Take out Navy shirt");
  expect(await button("Add: Navy shirt")).toBeOnTheScreen();
});

test("remix stops at ten pieces and says why", async () => {
  const shirts = Array.from({ length: 10 }, (_, n) =>
    item(`s${n}`, "top", `Shirt ${n}`),
  );
  api({
    "GET /api/v1/items": (_body, url) => {
      const items = url.includes("slot=top") ? shirts : [CHINOS];
      return json(200, { items, next_cursor: null, total: items.length });
    },
    [REMIX]: () => json(200, remixed({ total: 0, groups: [] })),
  });
  await show(<Remix />);
  for (let n = 0; n < 10; n++) await press(`Add: Shirt ${n}`);
  await add("Bottom", "Olive chinos");
  expect(toast).toHaveBeenCalledWith(
    "Up to 10 pieces. Take one out to add another.",
  );
  expect(screen.getByText("Chosen (10 of 10)")).toBeOnTheScreen();
});

test("remix without occasions sends the person to choose them", async () => {
  api({
    [REMIX]: () =>
      json(200, remixed({ needs_occasions: true, total: 0, groups: [] })),
  });
  await show(<Remix />);
  await add("Top", "Navy shirt");
  await add("Bottom", "Olive chinos");
  await press("Open settings");
  expect(mockRouter.push).toHaveBeenCalledWith("/settings");
});

test("remix asks again once the occasions are chosen in settings", async () => {
  let chosen = false;
  api({
    [REMIX]: () =>
      json(
        200,
        chosen
          ? remixed()
          : remixed({ needs_occasions: true, total: 0, groups: [] }),
      ),
    "PATCH /api/v1/profile": () => {
      chosen = true;
      return json(200, makeProfile({ occasion_ids: ["college"] }));
    },
  });
  function SettingsStandIn() {
    const save = useSaveProfile();
    return (
      <Button
        label="Save occasions"
        onPress={() => save.mutate({ occasion_ids: ["college"] })}
      />
    );
  }
  await show(
    <>
      <Remix />
      <SettingsStandIn />
    </>,
  );
  await add("Top", "Navy shirt");
  await add("Bottom", "Olive chinos");
  await button("Open settings");
  await press("Save occasions");
  expect(await screen.findByText(/^1 good outfit/)).toBeOnTheScreen();
});

test("remix never shows the last pieces' outfits for the new ones", async () => {
  let asked = 0;
  api({
    [REMIX]: () =>
      ++asked === 1
        ? json(200, remixed())
        : new Promise<Response>(() => undefined),
  });
  await show(<Remix />);
  await add("Top", "Navy shirt");
  await add("Bottom", "Olive chinos");
  await screen.findByText(/^1 good outfit/);
  await add("Footwear", "Brown loafers");

  expect(await screen.findByLabelText("Finding outfits")).toBeOnTheScreen();
  expect(screen.queryByText(/^1 good outfit/)).toBeNull();
});

test("more pieces that can't load say so, in the row and in the picker", async () => {
  api({
    "GET /api/v1/items": (_body, url) =>
      url.includes("cursor=")
        ? json(500, { error: { code: "internal", message: "Down." } })
        : json(200, { items: [SHIRT], next_cursor: "next", total: 2 }),
  });
  await show(<NewOutfit />);
  await button("Add: Navy shirt");
  await fireEvent(screen.getByTestId("piece-tray"), "endReached");
  expect(await screen.findByText("Couldn't load more.")).toBeOnTheScreen();
  expect(await button("Try again")).toBeEnabled();

  await press("Choose bottom");
  await press("Show more");
  expect(
    await screen.findByLabelText("Couldn't load more items."),
  ).toBeOnTheScreen();
});
