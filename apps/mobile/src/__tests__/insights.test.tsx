import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Alert as Confirm } from "react-native";

import CoverageCell from "../../app/insights/coverage";
import InsightsPage from "../../app/insights/index";
import { resetSession, startSession } from "../auth/session";
import type { Challenge, Insights } from "../insights/insights";
import { json, network } from "../test/network";
import { makeProfile, REFERENCE } from "../test/profileData";
import { renderThemed } from "../test/render";
import { gaps, owned, SHIRT } from "../test/shoppingData";

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  navigate: jest.fn(),
};
jest.mock("expo-router", () => ({
  useRouter: () => ({ ...mockRouter, canGoBack: () => true }),
  useLocalSearchParams: () => ({ occasion: "college", season: "summer" }),
}));

const INSIGHTS = "GET /api/v1/insights";
const CHALLENGE = "GET /api/v1/insights/challenge";
const START = "POST /api/v1/insights/challenge";
const STOP = "DELETE /api/v1/insights/challenge";
const CELL = "GET /api/v1/insights/coverage/college/summer";

const LOAFERS = owned("loafers", "Brown loafers", "footwear");

// Made up for tests, as the website's insights-content.test.tsx.
function insights(overrides: Partial<Insights> = {}): Insights {
  return {
    items: 6,
    logs: 5,
    days_logged_30: 3,
    needed_logs: 5,
    enough: true,
    most_worn: [{ item: LOAFERS, wears: 5, last_worn_on: "2026-10-19" }],
    least_worn: [{ item: SHIRT, wears: 0, last_worn_on: null }],
    by_month: [
      { month: "2026-08", days: 1 },
      { month: "2026-10", days: 3 },
    ],
    by_group: [{ id: "tops", name: "Tops", wears: 5 }],
    by_color: [{ id: "navy", name: "Navy", wears: 2, hex: "#1F2A44" }],
    cheapest: [
      {
        item: SHIRT,
        price: 150000,
        currency: "INR",
        wears: 3,
        per_wear: 50000,
      },
    ],
    dearest: [],
    needs_price: [LOAFERS],
    versatile: [{ item: SHIRT, outfits: 4 }],
    orphans: [
      { item: LOAFERS, outfits: 0, rescue: "A plain white shirt would help." },
    ],
    coverage: {
      occasion_ids: ["college"],
      seasons: ["summer", "winter"],
      cells: [
        { occasion_id: "college", season: "summer", outfits: 10, capped: true },
        { occasion_id: "college", season: "winter", outfits: 0, capped: false },
      ],
    },
    style: {
      wears: 12,
      palette: [
        { id: "navy", name: "Navy", share: 0.57, hex: null, chosen: false },
      ],
      formality: [{ id: "2", name: "Casual", share: 0.8, chosen: false }],
      styles: [{ id: "minimal", name: "Minimal", share: 0.4, chosen: true }],
    },
    declutter: [
      {
        item: owned("cap", "Red cap", "accessory"),
        last_worn_on: null,
        added_on: "2026-01-05",
        outfits: 1,
      },
    ],
    engine_version: "1.1",
    ...overrides,
  };
}

const RUNNING: NonNullable<Challenge["challenge"]> = {
  started_on: "2026-10-20",
  ends_on: "2026-12-18",
  day: 1,
  days: 60,
  finished: false,
  total: 4,
  worn: 1,
  unworn: [owned("tee", "Olive T-shirt"), owned("chinos", "Navy chinos")],
  unworn_count: 3,
};

function api(overrides: Parameters<typeof network>[0] = {}) {
  return network({
    "GET /api/v1/reference": () => json(200, REFERENCE),
    "GET /api/v1/profile": () => json(200, makeProfile()),
    [INSIGHTS]: () => json(200, insights()),
    [CHALLENGE]: () => json(200, { challenge: null, days: 60 }),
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
}

const press = async (name: string | RegExp) =>
  fireEvent.press(await screen.findByRole("button", { name }));

beforeEach(() => {
  resetSession();
  jest.clearAllMocks();
});
afterEach(() => jest.restoreAllMocks());

test("shows wear, value, versatility and style from the numbers given, in words too", async () => {
  api();
  await renderSignedIn(<InsightsPage />);

  expect(
    await screen.findByText(
      "6 items · 5 days of wear logged · 3 in the last 30 days",
    ),
  ).toBeOnTheScreen();
  expect(
    screen.getByLabelText(/^Brown loafers, 5 wears, last on /),
  ).toBeOnTheScreen();
  expect(screen.getByLabelText("White shirt, 0 wears")).toBeOnTheScreen();
  expect(
    screen.getByLabelText("White shirt, ₹500 a wear (₹1,500 ÷ 3)"),
  ).toBeOnTheScreen();
  expect(screen.getByText("A plain white shirt would help.")).toBeOnTheScreen();
  // Every bar says its name and number.
  for (const label of [
    "Aug 2026: 1 day",
    "Oct 2026: 3 days",
    "Tops: 5",
    "Navy: 2",
    "Navy: 57%",
    "Casual: 80%",
  ])
    expect(screen.getByLabelText(label)).toBeOnTheScreen();
  expect(screen.getByText("Minimal · 40% · you chose it")).toBeOnTheScreen();
  expect(
    screen.getByLabelText(
      /^Red cap, Not worn since you added it on .* · in 1 good outfit$/,
    ),
  ).toBeOnTheScreen();

  await press("Add a price for Brown loafers");
  expect(mockRouter.push).toHaveBeenLastCalledWith({
    pathname: "/item/edit/[id]",
    params: { id: "loafers" },
  });
  await press("White shirt, 4 outfits");
  expect(mockRouter.push).toHaveBeenLastCalledWith({
    pathname: "/item/[id]",
    params: { id: "shirt" },
  });
});

test("a square of the coverage map says how many outfits it has, and opens", async () => {
  api();
  await renderSignedIn(<InsightsPage />);

  await press(/^College \/ everyday, .*: 10\+ good outfits$/);
  expect(mockRouter.push).toHaveBeenLastCalledWith({
    pathname: "/insights/coverage",
    params: { occasion: "college", season: "summer" },
  });
  expect(
    screen.getByRole("button", {
      name: /^College \/ everyday, .*: no good outfits$/,
    }),
  ).toBeOnTheScreen();
});

test("asks for more days before ranking, and for occasions before counting outfits", async () => {
  api({
    [INSIGHTS]: () =>
      json(
        200,
        insights({
          logs: 4,
          enough: false,
          most_worn: [],
          least_worn: [],
          by_group: [],
          coverage: null,
          versatile: null,
          orphans: null,
          style: null,
        }),
      ),
  });
  await renderSignedIn(<InsightsPage />);

  expect(
    await screen.findByText(/^Log what you wear on 1 more day to see/),
  ).toBeOnTheScreen();
  expect(screen.queryByText("Most worn")).toBeNull();
  expect(screen.queryByText("Most versatile")).toBeNull();
  expect(screen.queryByText("The style you actually wear")).toBeNull();
  await press("Open Settings");
  expect(mockRouter.navigate).toHaveBeenCalledWith("/settings");
});

test("insights that can't load can be tried again; an empty wardrobe is asked to start", async () => {
  let failed = false;
  api({
    [INSIGHTS]: () => {
      if (failed) return json(200, insights({ items: 0 }));
      failed = true;
      return json(500, {});
    },
  });
  await renderSignedIn(<InsightsPage />);

  expect(
    await screen.findByText("Couldn't load your insights"),
  ).toBeOnTheScreen();
  await press("Try again");
  await press("Add an item");
  expect(mockRouter.push).toHaveBeenCalledWith("/item/new");
  expect(screen.queryByText("Days logged")).toBeNull();
});

test("starts the challenge, shows its progress, and stops only once it's confirmed", async () => {
  const confirm = jest.spyOn(Confirm, "alert").mockImplementation(() => {});
  let stopped = false;
  const { sent } = api({
    [CHALLENGE]: () => json(200, { challenge: null, days: 60 }),
    [START]: () => json(200, { challenge: RUNNING, days: 60 }),
    [STOP]: () => {
      stopped = true;
      return new Response(null, { status: 204 });
    },
  });
  await renderSignedIn(<InsightsPage />);

  await press("Start the challenge");
  expect(await screen.findByText(/^Day 1 of 60/)).toBeOnTheScreen();
  expect(
    screen.getByRole("progressbar", { name: "Pieces worn" }),
  ).toHaveAccessibilityValue({ min: 0, max: 4, now: 1, text: "1 of 4" });
  expect(screen.getByText("and 1 more")).toBeOnTheScreen();
  await press("Olive T-shirt");
  expect(mockRouter.push).toHaveBeenLastCalledWith({
    pathname: "/item/[id]",
    params: { id: "tee" },
  });

  await press("Stop the challenge");
  expect(sent.map((s) => s.route)).not.toContain(STOP);
  const buttons = confirm.mock.calls[0][2]!;
  buttons.find((b) => b.text === "Stop")!.onPress!();
  await waitFor(() => expect(stopped).toBe(true));
  expect(
    await screen.findByRole("button", { name: "Start the challenge" }),
  ).toBeOnTheScreen();
});

test("a finished challenge says how it went, and can be started again", async () => {
  api({
    [CHALLENGE]: () =>
      json(200, {
        challenge: {
          ...RUNNING,
          day: 62,
          finished: true,
          worn: 4,
          unworn: [],
          unworn_count: 0,
        },
        days: 60,
      }),
    [START]: () => json(200, { challenge: RUNNING, days: 60 }),
  });
  await renderSignedIn(<InsightsPage />);

  expect(
    await screen.findByText(/You wore 4 of 4 pieces in 60 days\.$/),
  ).toBeOnTheScreen();
  expect(
    screen.getByText("Every piece has been worn. Well done."),
  ).toBeOnTheScreen();
  await press("Start again");
  expect(await screen.findByText(/^Day 1 of 60/)).toBeOnTheScreen();
});

test("a square with outfits shows them", async () => {
  api({
    [CELL]: () =>
      json(200, {
        occasion_id: "college",
        season: "summer",
        outfits: [{ items: [SHIRT, LOAFERS], score: 0.8 }],
        missing: [],
        closest: [],
        staples: [],
      }),
  });
  await renderSignedIn(<CoverageCell />);

  expect(
    await screen.findByText("White shirt, Brown loafers"),
  ).toBeOnTheScreen();
  expect(screen.getByTestId("outfit-board")).toBeOnTheScreen();
  expect(screen.queryByText("No good outfit here yet.")).toBeNull();
});

test("an empty square says what's missing, the closest outfit, and what would help", async () => {
  let failed = false;
  api({
    [CELL]: () => {
      if (!failed) {
        failed = true;
        return json(500, {});
      }
      return json(200, {
        occasion_id: "college",
        season: "summer",
        outfits: [],
        missing: ["No light trousers."],
        closest: [{ items: [SHIRT], score: 0.4 }],
        staples: gaps().gaps[0].staples,
      });
    },
  });
  await renderSignedIn(<CoverageCell />);

  expect(
    await screen.findByText("Couldn't load these outfits"),
  ).toBeOnTheScreen();
  await press("Try again");
  expect(await screen.findByText("• No light trousers.")).toBeOnTheScreen();
  expect(screen.getByTestId("outfit-board")).toBeOnTheScreen();
  expect(
    screen.getByRole("button", { name: "Add to list: White sneakers" }),
  ).toBeOnTheScreen();
});
