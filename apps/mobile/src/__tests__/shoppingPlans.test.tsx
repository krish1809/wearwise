import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Linking } from "react-native";

import WeeklyPicks from "../../app/picks";
import SplitBudget from "../../app/shopping/budget";
import Compare from "../../app/shopping/compare";
import StarterPlan from "../../app/shopping/plan";
import { resetSession, startSession } from "../auth/session";
import type { Digest, DigestPick } from "../picks/picks";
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
jest.mock("expo-router", () => ({
  useRouter: () => ({ ...mockRouter, canGoBack: () => true }),
}));

const COMPARE = "GET /api/v1/candidates/compare";
const CAPSULE = "POST /api/v1/shopping/capsule";
const SPLIT = "POST /api/v1/shopping/split";
const STAPLE = "POST /api/v1/candidates/from-staple";
const LATEST = "GET /api/v1/digests/latest";
const WORK_OUT = "POST /api/v1/digests/preview";

const TEE = candidate({ id: "c2", display_name: "Olive tee", price: null });
const needsOccasions = () =>
  json(409, {
    error: { code: "needs_occasions", message: "Choose the occasions" },
  });

// Made up for tests, as the website's picks-content.test.tsx.
const PICK: DigestPick = {
  id: "p1",
  position: 0,
  kind: "buy",
  trend_name: "Olive chinos",
  trend_summary: "Everywhere this season.",
  name: "Olive cotton chinos",
  category_id: "chinos",
  color_primary: "olive",
  color_hex: "#6B6B3A",
  text: "They would make 4 new outfits with what you own.",
  verdict: "consider",
  new_outfits: 4,
  reasons: [{ code: "outfits", kind: "positive", text: "Makes 4 outfits." }],
  items: [SHIRT],
  query: "olive chinos",
  links: [{ shop_id: "a", shop: "Shop A", url: "https://a.example/olive" }],
  usual_spend: 150000,
  not_for_me: false,
};

function digest(overrides: Partial<Digest> = {}): Digest {
  return {
    id: "d1",
    week: "2026-W52",
    status: "built",
    note: null,
    season: "winter",
    subject: "Worth a look this week",
    intro: "",
    worked_out_at: "2026-12-26T10:00:00Z",
    sent_at: null,
    picks: [PICK],
    ...overrides,
  };
}

function api(overrides: Parameters<typeof network>[0] = {}) {
  return network({
    "GET /api/v1/reference": () => json(200, REFERENCE),
    "GET /api/v1/profile": () =>
      json(200, makeProfile({ budget_monthly: 300000 })),
    "GET /api/v1/categories": () => json(200, []),
    "GET /api/v1/candidates": () =>
      json(200, {
        candidates: [
          candidate(),
          TEE,
          candidate({ id: "c3", display_name: "Red cap", status: "purchased" }),
        ],
        needs_occasions: false,
      }),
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

const press = async (name: string | RegExp) =>
  fireEvent.press(await screen.findByRole("button", { name }));
const choose = async (name: string) =>
  fireEvent.press(await screen.findByRole("togglebutton", { name }));

beforeEach(() => {
  resetSession();
  jest.clearAllMocks();
});
afterEach(() => jest.restoreAllMocks());

test("compares the things chosen, measure by measure", async () => {
  let asked = "";
  api({
    [COMPARE]: (_body, url) => {
      asked = url;
      return json(200, {
        candidates: [
          { candidate: candidate(), analysis: analysis() },
          {
            candidate: TEE,
            analysis: analysis({
              verdict: "skip",
              closest: null,
              cost_per_new_outfit: null,
              cells: [],
            }),
          },
        ],
      });
    },
  });
  await renderSignedIn(<Compare />);

  await choose("Navy chinos");
  expect(screen.getByRole("button", { name: "Compare" })).toBeDisabled();
  await choose("Olive tee");
  // Something already bought isn't a choice any more.
  expect(screen.queryByText("Red cap")).toBeNull();
  await press("Compare");

  expect(await screen.findByLabelText("Navy chinos: Buy")).toBeOnTheScreen();
  expect(asked).toContain("id=c1&id=c2");
  expect(screen.getByLabelText("Olive tee: Skip")).toBeOnTheScreen();
  // Two cells, one of them already past ten outfits.
  expect(screen.getByLabelText("Navy chinos: 1 of 2")).toBeOnTheScreen();
  expect(screen.getByLabelText("Olive tee: Not given")).toBeOnTheScreen();
  expect(screen.getByLabelText("Olive tee: Nothing like it")).toBeOnTheScreen();
  await press("Open Olive tee");
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: "/shopping/[id]",
    params: { id: "c2" },
  });
});

test("something deleted since it was chosen leaves the comparison", async () => {
  const CAP = candidate({ id: "c3", display_name: "Red cap" });
  let rows = [candidate(), TEE, CAP];
  const asked: string[] = [];
  api({
    "GET /api/v1/candidates": () =>
      json(200, { candidates: rows, needs_occasions: false }),
    [COMPARE]: (_body, url) => {
      asked.push(url.split("?")[1]);
      return json(200, { candidates: [] });
    },
  });
  const client = await renderSignedIn(<Compare />);
  await choose("Navy chinos");
  await choose("Olive tee");
  // "Navy chinos" is deleted on its own page, with this one still open behind it.
  rows = [TEE, CAP];
  await act(() => client.invalidateQueries({ queryKey: ["candidates"] }));
  await waitFor(() => expect(screen.queryByText("Navy chinos")).toBeNull());
  expect(screen.getByRole("button", { name: "Compare" })).toBeDisabled();

  await choose("Red cap");
  await press("Compare");
  await waitFor(() => expect(asked).toEqual(["id=c2&id=c3"]));
});

test("comparing asks for occasions when it needs them", async () => {
  api({ [COMPARE]: needsOccasions });
  await renderSignedIn(<Compare />);

  await choose("Navy chinos");
  await choose("Olive tee");
  await press("Compare");
  await press("Open Settings");
  expect(mockRouter.navigate).toHaveBeenCalledWith("/settings");
});

test("plans in stages within a budget, and marks a step once it's on the list", async () => {
  const [staple] = gaps().gaps[0].staples;
  const { bodies } = api({
    [CAPSULE]: () =>
      json(200, {
        steps: [
          {
            staples: [
              { ...staple, usual_spend: 250000 },
              { ...staple, id: "tee", name: "White tee" },
            ],
            coverage_gain: 3,
            cost: 250000,
            stage: 1,
          },
        ],
        budget: 500000,
        total: 250000,
        unpriced_groups: [{ id: "tops", name: "Tops" }],
      }),
    [STAPLE]: () => json(201, candidate({ source: "archetype" })),
    "GET /api/v1/shopping/gaps": () => json(200, gaps()),
  });
  await renderSignedIn(<StarterPlan />);

  const budget = await screen.findByLabelText("Budget, in rupees (optional)");
  await fireEvent.changeText(budget, "some");
  await press("Plan it");
  expect(bodies(CAPSULE)).toEqual([]);
  await fireEvent.changeText(budget, "5,000");
  await press("Plan it");

  expect(
    await screen.findByText(
      /^2 pieces, about ₹2,500 at your usual spend \(budget ₹5,000\)/,
    ),
  ).toBeOnTheScreen();
  expect(bodies(CAPSULE)).toEqual([{ budget: 500000 }]);
  expect(screen.getByText("Together, a first outfit")).toBeOnTheScreen();
  expect(screen.getByText(/^No usual spend is set for tops/)).toBeOnTheScreen();
  await press("Add to list: White sneakers");
  expect(
    await screen.findByLabelText("White sneakers: on your list"),
  ).toBeOnTheScreen();
});

test("a plan needs no budget, and says when there's nothing to add", async () => {
  const { bodies } = api({
    [CAPSULE]: () =>
      json(200, { steps: [], budget: null, total: null, unpriced_groups: [] }),
  });
  await renderSignedIn(<StarterPlan />);

  await press("Plan it");
  expect(await screen.findByText(/^Nothing to add/)).toBeOnTheScreen();
  expect(bodies(CAPSULE)).toEqual([{ budget: null }]);
});

test("splits the monthly budget, and asks for the prices that are missing", async () => {
  const { bodies } = api({
    [SPLIT]: () =>
      json(200, {
        budget: 300000,
        chosen: [candidate()],
        left: [],
        unpriced: [TEE],
        coverage_gain: 2,
        spent: 180000,
        exhaustive: true,
      }),
  });
  await renderSignedIn(<SplitBudget />);

  const budget = await screen.findByLabelText("Budget, in rupees");
  await fireEvent.changeText(budget, "");
  await press("Work it out");
  expect(screen.getByText("Enter a budget in rupees.")).toBeOnTheScreen();
  await fireEvent.changeText(budget, "3000");
  await press("Work it out");

  expect(await screen.findByText("Buy this")).toBeOnTheScreen();
  expect(screen.getByText("₹1,800 of ₹3,000.")).toBeOnTheScreen();
  expect(screen.queryByText("Not this time")).toBeNull();
  expect(bodies(SPLIT)).toEqual([{ budget: 300000 }]);
  await press("Add a price for Olive tee");
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: "/shopping/edit/[id]",
    params: { id: "c2" },
  });
});

test("a split that fails says why, and can be asked for again", async () => {
  api({
    [SPLIT]: () =>
      json(429, { error: { code: "rate_limited", message: "Slow down." } }),
  });
  await renderSignedIn(<SplitBudget />);

  // It starts from the monthly budget.
  expect(await screen.findByDisplayValue("3000")).toBeOnTheScreen();
  await press("Work it out");
  expect(await screen.findByText("Slow down.")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Work it out" })).toBeEnabled();
});

test("before any picks it works them out; each has reasons, own pieces and shops", async () => {
  const open = jest.spyOn(Linking, "openURL").mockResolvedValue();
  api({
    [LATEST]: () =>
      json(404, { error: { code: "no_digest", message: "None yet." } }),
    [WORK_OUT]: () => json(200, digest()),
  });
  await renderSignedIn(<WeeklyPicks />);

  await press("Show this week's picks");
  expect(await screen.findByText("Worth a look")).toBeOnTheScreen();
  expect(screen.getByText("• Makes 4 outfits.")).toBeOnTheScreen();
  expect(screen.getByText(/you usually spend up to ₹1,500/)).toBeOnTheScreen();
  await press("Shop A, opens outside WearWise");
  expect(open).toHaveBeenCalledWith("https://a.example/olive");
  await press("White shirt");
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: "/item/[id]",
    params: { id: "shirt" },
  });
});

test("not for me is marked on the pick and can be undone", async () => {
  const NOT = "/api/v1/digest-picks/p1/not-for-me";
  const { sent } = api({
    [LATEST]: () => json(200, digest()),
    [`POST ${NOT}`]: () =>
      json(200, digest({ picks: [{ ...PICK, not_for_me: true }] })),
    [`DELETE ${NOT}`]: () => json(200, digest()),
  });
  await renderSignedIn(<WeeklyPicks />);

  await press("Not for me: Olive cotton chinos");
  expect(await screen.findByText("Marked not for me.")).toBeOnTheScreen();
  await press("Undo not for me: Olive cotton chinos");
  await waitFor(() =>
    expect(screen.queryByText("Marked not for me.")).toBeNull(),
  );
  expect(sent.map((s) => s.route)).toContain(`DELETE ${NOT}`);
});

test("with nothing worth buying it says so; picks that can't load can be tried again", async () => {
  let failed = false;
  api({
    [LATEST]: () => {
      if (failed)
        return json(
          200,
          digest({
            status: "sent",
            subject: "Nothing worth buying this week",
            note: "A good week to buy nothing.",
            picks: [],
          }),
        );
      failed = true;
      return json(500, {});
    },
  });
  await renderSignedIn(<WeeklyPicks />);

  expect(await screen.findByText("Couldn't load your picks")).toBeOnTheScreen();
  await press("Try again");
  expect(
    await screen.findByText("A good week to buy nothing."),
  ).toBeOnTheScreen();
  // Once it's emailed, the week's picks stay as they are.
  expect(
    screen.queryByRole("button", { name: "Work them out again" }),
  ).toBeNull();
});
