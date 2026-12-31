import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Linking, Alert as NativeAlert } from "react-native";

import Shopping from "../../app/shopping";
import CandidatePage from "../../app/shopping/[id]";
import EditCandidate from "../../app/shopping/edit/[id]";
import NewCandidate from "../../app/shopping/new";
import { resetSession, startSession } from "../auth/session";
import { toast } from "../components";
import { todayIso } from "../lib/dates";
import type { Candidate, LinkPreview } from "../shopping/shopping";
import { json, network } from "../test/network";
import { makeProfile, REFERENCE } from "../test/profileData";
import { renderThemed } from "../test/render";
import { analysis, candidate, gaps, SHIRT } from "../test/shoppingData";

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  navigate: jest.fn(),
};
let mockFocused = true;
let mockParams: Record<string, string> = { id: "c1" };
jest.mock("expo-router", () => ({
  useRouter: () => ({ ...mockRouter, canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
  useNavigation: () => ({ isFocused: () => mockFocused }),
}));

jest.mock("expo-image-picker", () => ({
  launchImageLibraryAsync: jest.fn(async () => ({
    canceled: false,
    assets: [{ uri: "file:///p.jpg", width: 900, height: 1200 }],
  })),
}));
jest.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg" },
  ImageManipulator: {
    manipulate: () => ({
      release: jest.fn(),
      renderAsync: async () => ({
        release: jest.fn(),
        saveAsync: async () => ({ uri: "file:///ready.jpg" }),
      }),
    }),
  },
}));

const LIST = "GET /api/v1/candidates";
const CREATE = "POST /api/v1/candidates";
const STAPLE = "POST /api/v1/candidates/from-staple";
const ONE = "GET /api/v1/candidates/c1";
const UPDATE = "PATCH /api/v1/candidates/c1";
const DELETE = "DELETE /api/v1/candidates/c1";
const ANALYSIS = "GET /api/v1/candidates/c1/analysis";
const BUY = "POST /api/v1/candidates/c1/purchase";
const TRY = "POST /api/v1/candidates/c1/try";
const GAPS = "GET /api/v1/shopping/gaps";
const SHOP = "GET /api/v1/shopping/shop";
const PREVIEW = "POST /api/v1/links/preview";

function page(overrides: Partial<LinkPreview> = {}): LinkPreview {
  return {
    outcome: "ok",
    url: "https://shop.example.com/p/1",
    fetched_at: "2026-12-26T10:00:00Z",
    site: "shop.example.com",
    title: "Slim navy chinos",
    brand: "Plain Co",
    image_url: null,
    price: 149900,
    other_currency: null,
    category_id: "chinos",
    color_primary: "navy",
    fabric: "cotton",
    ...overrides,
  };
}

const list = (...candidates: Candidate[]) =>
  json(200, { candidates, needs_occasions: false });

const needsOccasions = () =>
  json(409, {
    error: { code: "needs_occasions", message: "Choose the occasions" },
  });

function api(overrides: Parameters<typeof network>[0] = {}) {
  return network({
    "GET /api/v1/reference": () => json(200, REFERENCE),
    "GET /api/v1/profile": () => json(200, makeProfile()),
    "GET /api/v1/categories": () =>
      json(200, [
        {
          id: "chinos",
          name: "Chinos",
          group_id: "tops",
          slot: "bottom",
          sections: ["menswear"],
          custom: false,
          formality_default: 3,
          warmth: 1,
          wears_before_wash: 4,
        },
      ]),
    "GET /api/v1/items": () =>
      json(200, { items: [SHIRT], next_cursor: null, total: 1 }),
    [LIST]: () => list(candidate()),
    [GAPS]: () => json(200, gaps()),
    [ONE]: () => json(200, candidate()),
    [ANALYSIS]: () => json(200, analysis()),
    ...overrides,
  });
}

async function renderSignedIn(ui: ReactElement) {
  await startSession({ access_token: "access-1", refresh_token: "refresh-1" });
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  await renderThemed(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
  return client;
}

const button = (name: string | RegExp) => screen.findByRole("button", { name });
const press = async (name: string | RegExp) =>
  fireEvent.press(await button(name));
const chip = async (name: string) =>
  fireEvent.press(await screen.findByRole("togglebutton", { name }));

beforeEach(() => {
  resetSession();
  mockFocused = true;
  jest.clearAllMocks();
});
afterEach(() => jest.restoreAllMocks());

// The list

test("shows what would add the most, and puts a staple on the list", async () => {
  let added = false;
  const { bodies } = api({
    [LIST]: () => (added ? list(candidate({ source: "archetype" })) : list()),
    [STAPLE]: () => {
      added = true;
      return json(201, candidate({ source: "archetype" }));
    },
  });
  await renderSignedIn(<Shopping />);

  expect(await screen.findByText("Nothing on your list yet")).toBeOnTheScreen();
  expect(
    await screen.findByText("4 new good outfits, for college."),
  ).toBeOnTheScreen();
  await press("Add to list: White sneakers");

  await waitFor(() =>
    expect(bodies(STAPLE)).toEqual([{ archetype_id: "white_sneakers" }]),
  );
  expect(await button(/^Navy chinos, /)).toBeOnTheScreen();
});

test("a staple taken off the list again can be put back", async () => {
  let listed = false;
  const staple = { ...gaps().gaps[0].staples[0] };
  api({
    [GAPS]: () =>
      json(
        200,
        gaps({
          gaps: [
            { ...gaps().gaps[0], staples: [{ ...staple, on_list: listed }] },
          ],
        }),
      ),
    [STAPLE]: () => {
      listed = true;
      return json(201, candidate({ source: "archetype" }));
    },
  });
  const client = await renderSignedIn(<Shopping />);

  await press("Add to list: White sneakers");
  expect(
    await screen.findByLabelText("White sneakers: on your list"),
  ).toBeOnTheScreen();
  // Deleted on its own page, with this one still open behind it.
  listed = false;
  await act(() => client.invalidateQueries({ queryKey: ["shopping", "gaps"] }));
  expect(await button("Add to list: White sneakers")).toBeOnTheScreen();
});

test("groups the list by where each stands, with its verdict and dated price", async () => {
  api({
    [LIST]: () =>
      list(
        candidate({ status: "buy_next", verdict: "buy" }),
        candidate({ id: "c2", display_name: "Olive tee", price: null }),
        candidate({ id: "c3", display_name: "Red cap", status: "skipped" }),
      ),
  });
  await renderSignedIn(<Shopping />);

  expect(await screen.findByText("Buy next")).toBeOnTheScreen();
  expect(
    await button(/^Navy chinos, Buy, ₹1,800 · noted on .*, may have changed$/),
  ).toBeOnTheScreen();
  expect(await button("Olive tee, Not checked yet")).toBeOnTheScreen();
  // What's been skipped starts folded.
  expect(screen.queryByText("Red cap")).toBeNull();
  await press("Skipped (1)");
  await press(/^Red cap, /);
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: "/shopping/[id]",
    params: { id: "c3" },
  });
});

test("asks about something once its waiting day has come; skipping can be undone", async () => {
  const success = jest.spyOn(toast, "success").mockReturnValue("");
  const { bodies } = api({
    [LIST]: () =>
      list(candidate({ remind_on: "2026-12-20", reminder_due: true })),
    [UPDATE]: () => json(200, candidate({ status: "skipped" })),
  });
  await renderSignedIn(<Shopping />);

  await press("Skip Navy chinos");
  await waitFor(() => expect(success).toHaveBeenCalled());
  const { action } = success.mock.calls[0][1] as unknown as {
    action: { onClick: () => void };
  };
  await act(async () => action.onClick());
  await waitFor(() =>
    expect(bodies(UPDATE)).toEqual([
      { status: "skipped" },
      { status: "considering" },
    ]),
  );
});

test("each part of the page can be tried again when it fails", async () => {
  const failing = new Set([LIST, GAPS]);
  api({
    [LIST]: () => (failing.has(LIST) ? json(500, {}) : list(candidate())),
    [GAPS]: () => (failing.has(GAPS) ? json(500, {}) : json(200, gaps())),
  });
  await renderSignedIn(<Shopping />);

  expect(
    await screen.findByText("Couldn't work out your gaps"),
  ).toBeOnTheScreen();
  expect(
    await screen.findByText("Couldn't load your shopping list"),
  ).toBeOnTheScreen();
  failing.clear();
  for (const again of screen.getAllByRole("button", { name: "Try again" }))
    await fireEvent.press(again);
  expect(await button(/^Navy chinos, /)).toBeOnTheScreen();
  expect(await button("Add to list: White sneakers")).toBeOnTheScreen();
});

test("asks for occasions before working out gaps", async () => {
  api({ [GAPS]: () => json(200, gaps({ needs_occasions: true, gaps: [] })) });
  await renderSignedIn(<Shopping />);

  await press("Open Settings");
  expect(mockRouter.navigate).toHaveBeenCalledWith("/settings");
});

test("finds a staple in the shops, outside the app", async () => {
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue();
  let asked = "";
  api({
    [SHOP]: (_body, url) => {
      asked = url;
      return json(200, {
        query: "white sneakers",
        links: [
          { shop_id: "a", shop: "Shop A", url: "https://a.example/?q=white" },
        ],
        price_cap: 250000,
        group_name: "Footwear",
        products: null,
      });
    },
  });
  await renderSignedIn(<Shopping />);

  await press("White sneakers: find it in shops");
  await press("Shop A, opens outside WearWise");
  expect(asked).toContain("archetype_id=white_sneakers");
  expect(open).toHaveBeenCalledWith("https://a.example/?q=white");
  expect(screen.getByText(/Look for under ₹2,500/)).toBeOnTheScreen();
  // Nothing is said about a demo catalogue when none is loaded.
  expect(screen.queryByText("From the demo catalogue")).toBeNull();
  await press("Paste its link");
  expect(mockRouter.push).toHaveBeenCalledWith("/shopping/new");
});

test("in the shop sheet, an added product and a page that won't open say so there", async () => {
  jest.spyOn(Linking, "openURL").mockRejectedValue(new Error("no browser"));
  api({
    [SHOP]: () =>
      json(200, {
        query: "white sneakers",
        links: [{ shop_id: "a", shop: "Shop A", url: "https://a.example/" }],
        price_cap: null,
        group_name: "Footwear",
        products: [
          {
            id: "p1",
            title: "Canvas shoes",
            brand: null,
            url: null,
            image_url: null,
            price: null,
            category_id: "sneakers",
            color_primary: "white",
            hex: "#FFFFFF",
            is_demo: true,
            source: "demo",
            fetched_at: "2026-12-26T10:00:00Z",
            coverage_gain: 0,
            new_outfits: 0,
            redundancy: 0,
            closest: null,
          },
        ],
      }),
    "POST /api/v1/candidates/from-catalog": () => json(201, candidate()),
  });
  await renderSignedIn(<Shopping />);

  await press("White sneakers: find it in shops");
  await press("Shop A, opens outside WearWise");
  expect(await screen.findByText("Couldn't open that page.")).toBeOnTheScreen();
  await press("Add Canvas shoes to your list");
  expect(await screen.findByText("On your list")).toBeOnTheScreen();
  expect(
    screen.queryByRole("button", { name: "Add Canvas shoes to your list" }),
  ).toBeNull();
});

// The verdict

test("shows the verdict, its reasons, and the numbers behind it", async () => {
  api();
  await renderSignedIn(<CandidatePage />);

  expect(await screen.findByLabelText("Buy")).toBeOnTheScreen();
  expect(screen.getByText("A first outfit for college.")).toBeOnTheScreen();
  expect(
    screen.getByLabelText("Worth knowing: Similar to your black chinos."),
  ).toBeOnTheScreen();
  expect(screen.getByLabelText("Cost per new outfit: ₹300")).toBeOnTheScreen();
  expect(
    screen.getByLabelText("Closest you own: Black chinos, 71% alike"),
  ).toBeOnTheScreen();
  // A gap that opens reads "None to 3"; a full one stays "10+".
  expect(screen.getByLabelText("Monsoon: None to 3")).toBeOnTheScreen();
  expect(screen.getByLabelText("Summer: 10+")).toBeOnTheScreen();
  expect(screen.getByText("Goes with 1 thing you own")).toBeOnTheScreen();
  expect(screen.getByText("White shirt, this navy chinos")).toBeOnTheScreen();
});

test("an accessory is judged by the outfits it finishes", async () => {
  api({ [ANALYSIS]: () => json(200, analysis({ kind: "accessory" })) });
  await renderSignedIn(<CandidatePage />);

  expect(
    await screen.findByLabelText("Good outfits it finishes: 6"),
  ).toBeOnTheScreen();
  expect(screen.queryByText("Try it with your pieces")).toBeNull();
  expect(screen.queryByText("Where it adds outfits")).toBeNull();
});

test("without occasions the page still shows, and asks for them", async () => {
  api({ [ANALYSIS]: needsOccasions });
  await renderSignedIn(<CandidatePage />);

  expect(await button("Open Settings")).toBeOnTheScreen();
  expect(screen.getByRole("header", { name: "Navy chinos" })).toBeOnTheScreen();
});

test("a verdict that can't be worked out can be tried again", async () => {
  let failed = false;
  api({
    [ANALYSIS]: () => {
      if (failed) return json(200, analysis());
      failed = true;
      return json(500, {});
    },
  });
  await renderSignedIn(<CandidatePage />);

  expect(
    await screen.findByText("Couldn't work out what it would add"),
  ).toBeOnTheScreen();
  await press("Try again");
  expect(await screen.findByLabelText("Buy")).toBeOnTheScreen();
});

test("one that's gone says so", async () => {
  api({
    [ONE]: () =>
      json(404, { error: { code: "candidate_not_found", message: "Gone" } }),
    [ANALYSIS]: () => json(404, {}),
  });
  await renderSignedIn(<CandidatePage />);

  expect(
    await screen.findByText("That isn't on your shopping list"),
  ).toBeOnTheScreen();
});

test("moves it along the list, and asks again in two weeks", async () => {
  const { bodies } = api({
    [UPDATE]: (body) => json(200, candidate(body as Partial<Candidate>)),
  });
  await renderSignedIn(<CandidatePage />);

  await chip("Buy next");
  await waitFor(() => expect(bodies(UPDATE)).toEqual([{ status: "buy_next" }]));
  await waitFor(() =>
    expect(screen.getByRole("togglebutton", { name: "2 weeks" })).toBeEnabled(),
  );
  await chip("2 weeks");
  const day = new Date();
  day.setDate(day.getDate() + 14);
  await waitFor(() =>
    expect(bodies(UPDATE)[1]).toEqual({ remind_on: todayIso(day) }),
  );
});

test("buying it sends the price paid in paise and opens the new item", async () => {
  const { bodies } = api({ [BUY]: () => json(201, { item_id: "item-9" }) });
  await renderSignedIn(<CandidatePage />);

  await press("I bought it");
  const price = screen.getByLabelText("Price paid, in rupees (optional)");
  const day = screen.getByLabelText("Bought on (optional)");
  await fireEvent.changeText(price, "lots");
  await fireEvent.changeText(day, "2999-01-01");
  await press("Add to wardrobe");
  expect(bodies(BUY)).toEqual([]);
  expect(screen.getByText(/^Write a day up to today/)).toBeOnTheScreen();

  await fireEvent.changeText(price, "1,650");
  await fireEvent.changeText(day, "2026-12-01");
  await press("Add to wardrobe");
  await waitFor(() =>
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: "/item/[id]",
      params: { id: "item-9" },
    }),
  );
  expect(bodies(BUY)).toEqual([
    { price: 165000, purchased_on: "2026-12-01", size_label: null },
  ]);
});

test("a purchase that fails keeps the sheet; one that fails after Cancel still says so", async () => {
  const error = jest.spyOn(toast, "error").mockReturnValue("");
  let answer: (response: Response) => void = () => undefined;
  api({ [BUY]: () => new Promise((resolve) => (answer = resolve)) });
  await renderSignedIn(<CandidatePage />);
  const refused = () =>
    json(409, { error: { code: "bought", message: "Already bought." } });

  await press("I bought it");
  await press("Add to wardrobe");
  await act(async () => answer(refused()));
  expect(await screen.findByText("Already bought.")).toBeOnTheScreen();

  await press("Add to wardrobe");
  await press("Cancel");
  await act(async () => answer(refused()));
  await waitFor(() => expect(error).toHaveBeenCalledWith("Already bought."));
});

test("removes it after asking, and goes back", async () => {
  const ask = jest.spyOn(NativeAlert, "alert").mockImplementation();
  const { sent } = api({ [DELETE]: () => new Response(null, { status: 204 }) });
  await renderSignedIn(<CandidatePage />);

  await press("Delete");
  expect(sent.map((s) => s.route)).not.toContain(DELETE);
  await act(async () => ask.mock.calls[0][2]![1].onPress!());
  await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
});

test("once bought, it links to the item and shows no verdict", async () => {
  const { sent } = api({
    [ONE]: () =>
      json(200, candidate({ status: "purchased", item_id: "item-9" })),
  });
  await renderSignedIn(<CandidatePage />);

  await press("See it in your wardrobe");
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: "/item/[id]",
    params: { id: "item-9" },
  });
  expect(sent.map((s) => s.route)).not.toContain(ANALYSIS);
  expect(screen.queryByRole("button", { name: "I bought it" })).toBeNull();
});

test("tries it with owned pieces and scores that outfit", async () => {
  const { bodies } = api({
    [TRY]: () =>
      json(200, {
        complete: true,
        message: null,
        score: 0.82,
        good: true,
        reasons: [],
      }),
  });
  await renderSignedIn(<CandidatePage />);

  await press("Add: White shirt");
  expect(await screen.findByText("Score 82 of 100")).toBeOnTheScreen();
  expect(bodies(TRY)).toEqual([
    { item_ids: ["shirt"], occasion_id: "college" },
  ]);
  await press("With it: White shirt");
  expect(
    await screen.findByText("Add a piece or two below."),
  ).toBeOnTheScreen();
});

test("changing its details scores the try-on again", async () => {
  let score = 0.82;
  api({
    [TRY]: () =>
      json(200, {
        complete: true,
        message: null,
        score,
        good: true,
        reasons: [],
      }),
    [UPDATE]: () => {
      score = 0.41;
      return json(200, candidate({ color_primary: "olive" }));
    },
  });
  await renderSignedIn(
    <>
      <CandidatePage />
      <EditCandidate />
    </>,
  );
  await press("Add: White shirt");
  expect(await screen.findByText("Score 82 of 100")).toBeOnTheScreen();

  await press("Save changes");
  expect(await screen.findByText("Score 41 of 100")).toBeOnTheScreen();
});

// Adding and editing

test("a shop picture whose address is too long to keep is left out", async () => {
  const { bodies } = api({
    [PREVIEW]: () =>
      json(
        200,
        page({ image_url: `https://img.example.com/${"a".repeat(500)}.jpg` }),
      ),
    [CREATE]: () => json(201, candidate()),
  });
  await renderSignedIn(<NewCandidate />);
  await fireEvent.changeText(
    await screen.findByLabelText("Product link"),
    "https://shop.example.com/p/1",
  );
  await press("Read the page");
  await screen.findByDisplayValue("Slim navy chinos");
  await press("Add to shopping list");
  await waitFor(() =>
    expect(bodies(CREATE)).toEqual([
      expect.objectContaining({ image_url: null }),
    ]),
  );
});

test("a link shared from another app is filled in, and read when the person says so", async () => {
  mockParams = { link: "https://shop.example.com/p/1" };
  try {
    const { bodies } = api({ [PREVIEW]: () => json(200, page()) });
    await renderSignedIn(<NewCandidate />);

    expect(
      await screen.findByDisplayValue("https://shop.example.com/p/1"),
    ).toBeOnTheScreen();
    expect(bodies(PREVIEW)).toEqual([]);

    await press("Read the page");
    expect(
      await screen.findByDisplayValue("Slim navy chinos"),
    ).toBeOnTheScreen();
    expect(bodies(PREVIEW)).toEqual([{ url: "https://shop.example.com/p/1" }]);
  } finally {
    mockParams = { id: "c1" };
  }
});

test("a pasted link fills the form, and is saved as read from the page", async () => {
  const { bodies } = api({
    [PREVIEW]: () => json(200, page()),
    [CREATE]: () => json(201, candidate()),
  });
  await renderSignedIn(<NewCandidate />);

  const link = await screen.findByLabelText("Product link");
  await fireEvent.changeText(link, "shop.example.com/p/1");
  await press("Read the page");
  expect(
    screen.getByText("Paste a link that starts with https://."),
  ).toBeOnTheScreen();
  expect(bodies(PREVIEW)).toEqual([]);

  await fireEvent.changeText(link, "https://shop.example.com/p/1");
  await press("Read the page");
  expect(await screen.findByDisplayValue("Slim navy chinos")).toBeOnTheScreen();
  expect(screen.getByDisplayValue("1499")).toBeOnTheScreen();
  await press("Add to shopping list");
  await waitFor(() =>
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: "/shopping/[id]",
      params: { id: "c1" },
    }),
  );
  expect(bodies(CREATE)).toEqual([
    expect.objectContaining({
      source: "link",
      name: "Slim navy chinos",
      url: "https://shop.example.com/p/1",
      price: 149900,
      category_id: "chinos",
      color_primary: "navy",
    }),
  ]);
});

test("a photo still uploading when a page is read doesn't join the page's details", async () => {
  let uploaded: (response: Response) => void = () => undefined;
  const { bodies, sent } = api({
    "POST /api/v1/photos": () =>
      new Promise<Response>((resolve) => (uploaded = resolve)),
    [PREVIEW]: () => json(200, page()),
    [CREATE]: () => json(201, candidate()),
  });
  await renderSignedIn(<NewCandidate />);
  await press("Choose a photo");
  await waitFor(() =>
    expect(sent.map((s) => s.route)).toContain("POST /api/v1/photos"),
  );
  await fireEvent.changeText(
    await screen.findByLabelText("Product link"),
    "https://shop.example.com/p/1",
  );
  await press("Read the page");
  await screen.findByDisplayValue("Slim navy chinos");
  await act(async () =>
    uploaded(
      json(201, {
        id: "ph1",
        dominant_hex: "#AA0000",
        suggested_color: "red",
        width: 900,
        height: 1200,
      }),
    ),
  );
  await press("Add to shopping list");

  await waitFor(() => expect(bodies(CREATE)).toHaveLength(1));
  expect(bodies(CREATE)[0]).toMatchObject({ color_hex: null });
  expect(bodies(CREATE)[0]).not.toHaveProperty("photo_id");
});

test("a shop that can't be read keeps the link, and the rest is the person's own", async () => {
  const { bodies } = api({
    [PREVIEW]: () => json(200, page({ outcome: "blocked", title: null })),
    [CREATE]: () => json(201, candidate()),
  });
  await renderSignedIn(<NewCandidate />);

  await fireEvent.changeText(
    await screen.findByLabelText("Product link"),
    "https://shop.example.com/p/1",
  );
  await press("Read the page");
  expect(
    await screen.findByText(/doesn't allow apps like WearWise/),
  ).toBeOnTheScreen();
  await press("Add to shopping list");
  expect(
    screen.getByText("Choose what kind of thing it is."),
  ).toBeOnTheScreen();
  expect(bodies(CREATE)).toEqual([]);

  await chip("Navy");
  await press("Category: not chosen");
  await fireEvent.press(await screen.findByRole("radio", { name: "Chinos" }));
  await press("Add to shopping list");
  await waitFor(() =>
    expect(bodies(CREATE)).toEqual([
      expect.objectContaining({
        source: "manual",
        url: "https://shop.example.com/p/1",
        category_id: "chinos",
      }),
    ]),
  );
});

test("saving after going elsewhere doesn't move the person", async () => {
  let answer: (response: Response) => void = () => undefined;
  api({
    [PREVIEW]: () => json(200, page()),
    [CREATE]: () => new Promise((resolve) => (answer = resolve)),
  });
  const success = jest.spyOn(toast, "success").mockReturnValue("");
  await renderSignedIn(<NewCandidate />);
  await fireEvent.changeText(
    await screen.findByLabelText("Product link"),
    "https://shop.example.com/p/1",
  );
  await press("Read the page");
  await screen.findByDisplayValue("Slim navy chinos");
  await press("Add to shopping list");
  mockFocused = false;
  await act(async () => answer(json(201, candidate())));

  await waitFor(() => expect(success).toHaveBeenCalled());
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

test("editing leaves where it came from alone, and shows the API's field errors", async () => {
  let refused = false;
  const { bodies } = api({
    [UPDATE]: () => {
      if (refused) return json(200, candidate());
      refused = true;
      return json(422, {
        error: {
          code: "invalid",
          message: "Check the form.",
          fields: { brand: "Too long." },
        },
      });
    },
  });
  await renderSignedIn(<EditCandidate />);

  await fireEvent.changeText(
    await screen.findByLabelText("Brand (optional)"),
    "Plain Co",
  );
  await press("Save changes");
  expect(await screen.findByText("Too long.")).toBeOnTheScreen();
  await press("Save changes");
  await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
  expect(bodies(UPDATE)[1]).toMatchObject({ brand: "Plain Co", price: 180000 });
  expect(bodies(UPDATE)[1]).not.toHaveProperty("source");
});
