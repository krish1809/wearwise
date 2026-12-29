import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";

import Home from "../../app/(tabs)/index";
import { AuthProvider, type User, useAuth } from "../auth/AuthProvider";
import { refreshStore } from "../auth/refreshStore";
import { resetSession, startSession } from "../auth/session";
import { toast } from "../components";
import { todayIso } from "../lib/dates";
import { json, network } from "../test/network";
import { makeProfile, REFERENCE } from "../test/profileData";
import { renderThemed } from "../test/render";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
  useFocusEffect: jest.fn(),
}));

const TODAY = todayIso();

const USER: User = {
  id: "u1",
  email: "sam@example.com",
  name: "Sam Lee",
  onboarding_completed: true,
  is_demo: false,
  created_at: "2026-12-19T10:00:00Z",
  demo_ends_at: null,
};

function item(id: string, name: string, slot: string) {
  return {
    id,
    display_name: name,
    category_id: slot,
    slot,
    color_primary: "navy",
    color_hex: null,
    status: "available",
    archived: false,
    photo: null,
  };
}

const PIECES = [
  { slot: "top", core: true, item: item("i1", "White oxford shirt", "top") },
  { slot: "bottom", core: true, item: item("i2", "Navy chinos", "bottom") },
  {
    slot: "footwear",
    core: true,
    item: item("i3", "Brown loafers", "footwear"),
  },
];

function day(overrides = {}) {
  return {
    day: TODAY,
    occasion_id: null,
    occasion_source: "none",
    events: [],
    weather: { source: "forecast", feels_like: 29.6, rain_chance: 20 },
    pieces: [],
    reasons: [],
    score: null,
    missing: [],
    locked: false,
    worn: false,
    outdated: false,
    ...overrides,
  };
}

const week = (today = {}) => ({
  start: TODAY,
  days: [day(today)],
  laundry_weekday: null,
  engine_version: "test",
});

const NO_INSIGHTS = {
  items: 3,
  logs: 0,
  needed_logs: 10,
  enough: false,
  most_worn: [],
  least_worn: [],
  by_month: [],
  by_group: [],
  by_color: [],
  cheapest: [],
  dearest: [],
  needs_price: [],
  versatile: null,
  orphans: null,
  coverage: null,
};

const WEAR = `POST /api/v1/plan/days/${TODAY}/wear`;
const GENERATE = "POST /api/v1/plan/generate";
const DISMISS = "POST /api/v1/onboarding/reminder/dismiss";

function api(overrides: Parameters<typeof network>[0] = {}) {
  return network({
    "GET /api/v1/auth/me": () => json(200, USER),
    "GET /api/v1/wear-logs": () => json(200, { logs: [], next_cursor: null }),
    "GET /api/v1/plan": () => json(200, week()),
    "GET /api/v1/reference": () => json(200, REFERENCE),
    "GET /api/v1/insights": () => json(200, NO_INSIGHTS),
    "GET /api/v1/profile": () => json(200, makeProfile()),
    ...overrides,
  });
}

/** As the router's guard: Home only once the sign-in is confirmed. */
function SignedInOnly() {
  const { state } = useAuth();
  return state.status === "signed-in" ? <Home /> : null;
}

async function renderHome() {
  await startSession({ access_token: "access-1", refresh_token: "refresh-1" });
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  await renderThemed(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <SignedInOnly />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  resetSession();
  await refreshStore.clear();
  jest.clearAllMocks();
});

test("today's planned outfit, with the weather, is marked as worn", async () => {
  let worn = false;
  const { bodies } = api({
    "GET /api/v1/plan": () => json(200, week({ pieces: PIECES, worn })),
    [WEAR]: () => {
      worn = true;
      return json(200, day({ pieces: PIECES, worn: true }));
    },
  });
  await renderHome();

  expect(
    await screen.findByText(
      "Planned: White oxford shirt, navy chinos and brown loafers.",
    ),
  ).toBeOnTheScreen();
  expect(
    screen.getByText("Feels like 30°, 20% chance of rain"),
  ).toBeOnTheScreen();
  expect(screen.getByRole("header", { name: "Hello, Sam" })).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("button", { name: "I wore this" }));

  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith("Marked as worn today"),
  );
  expect(bodies(WEAR)).toHaveLength(1);
});

test("what was worn today replaces the plan", async () => {
  api({
    "GET /api/v1/wear-logs": () =>
      json(200, {
        logs: [
          {
            id: "w1",
            worn_on: TODAY,
            outfit_id: null,
            outfit_name: null,
            occasion_id: null,
            note: null,
            pieces: [
              { slot: "top", item: null, name: "Grey tee", removed: false },
              {
                slot: "bottom",
                item: null,
                name: "Blue jeans",
                removed: false,
              },
            ],
          },
        ],
        next_cursor: null,
      }),
  });
  await renderHome();

  expect(
    await screen.findByText("You wore Grey tee and blue jeans."),
  ).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "I wore this" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Plan my week" })).toBeNull();
  await fireEvent.press(
    screen.getByRole("button", { name: "See the wear log" }),
  );
  expect(mockPush).toHaveBeenCalledWith("/worn");
});

test("with nothing planned, Plan my week fills in today's outfit", async () => {
  const { bodies } = api({
    [GENERATE]: () => json(200, week({ pieces: PIECES })),
  });
  await renderHome();
  expect(
    await screen.findByText(/Nothing logged for today yet/),
  ).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("button", { name: "Plan my week" }));

  expect(
    await screen.findByRole("button", { name: "I wore this" }),
  ).toBeOnTheScreen();
  expect(bodies(GENERATE)).toEqual([{ start: TODAY }]);
});

test("a day the wardrobe can't fill says what's missing", async () => {
  const missing = "There's no footwear in the wardrobe yet.";
  api({ "GET /api/v1/plan": () => json(200, week({ missing: [missing] })) });
  await renderHome();

  expect(await screen.findByText(missing)).toBeOnTheScreen();
});

test("when today can't load, Try again loads it", async () => {
  let fail = true;
  api({
    "GET /api/v1/plan": () =>
      fail
        ? json(500, {
            error: { code: "internal", message: "Something broke." },
          })
        : json(200, week()),
  });
  await renderHome();

  expect(await screen.findByText("Something broke.")).toBeOnTheScreen();
  fail = false;
  await fireEvent.press(screen.getByRole("button", { name: "Try again" }));

  expect(
    await screen.findByText(/Nothing logged for today yet/),
  ).toBeOnTheScreen();
});

test("without a connection, the saved plan shows though today's log can't load", async () => {
  api({
    "GET /api/v1/plan": () => json(200, week({ pieces: PIECES })),
    "GET /api/v1/wear-logs": () => {
      throw new TypeError("Network request failed");
    },
  });
  await renderHome();

  expect(
    await screen.findByText(
      "Planned: White oxford shirt, navy chinos and brown loafers.",
    ),
  ).toBeOnTheScreen();
  expect(screen.queryByText(/Nothing logged for today/)).toBeNull();
});

test("one insight shows when there is something to say", async () => {
  api({
    "GET /api/v1/insights": () =>
      json(200, {
        ...NO_INSIGHTS,
        needs_price: [item("i1", "White oxford shirt", "top")],
      }),
  });
  await renderHome();

  expect(
    await screen.findByText(
      "1 worn piece has no price, so there's no cost per wear yet.",
    ),
  ).toBeOnTheScreen();
  await fireEvent.press(
    screen.getByRole("button", { name: "See all insights" }),
  );
  expect(mockPush).toHaveBeenCalledWith("/insights");
});

test("after Skip all, Home offers to finish setting up, or not now", async () => {
  const { bodies } = api({
    "GET /api/v1/profile": () =>
      json(200, makeProfile({ show_onboarding_reminder: true })),
    [DISMISS]: () => new Response(null, { status: 204 }),
  });
  await renderHome();

  await fireEvent.press(
    await screen.findByRole("button", { name: "Finish setup" }),
  );
  expect(mockPush).toHaveBeenCalledWith("/onboarding");

  await fireEvent.press(screen.getByRole("button", { name: "Not now" }));
  await waitFor(() =>
    expect(
      screen.queryByRole("header", { name: "Finish setting up WearWise" }),
    ).toBeNull(),
  );
  expect(bodies(DISMISS)).toHaveLength(1);
});

test("Home opens outfit suggestions", async () => {
  api();
  await renderHome();

  await fireEvent.press(
    await screen.findByRole("button", { name: "Suggest outfits" }),
  );
  expect(mockPush).toHaveBeenCalledWith("/suggest");
});

test("a demo can be left from Home, which signs the phone out", async () => {
  const { bodies } = api({
    "GET /api/v1/auth/me": () =>
      json(200, {
        ...USER,
        is_demo: true,
        demo_ends_at: "2026-12-30T10:00:00Z",
      }),
    "POST /api/v1/auth/app/logout": () => new Response(null, { status: 204 }),
  });
  await renderHome();

  await fireEvent.press(
    await screen.findByRole("button", { name: "Leave the demo" }),
  );

  await waitFor(() =>
    expect(screen.queryByText("Hello, Sam")).not.toBeOnTheScreen(),
  );
  expect(await refreshStore.get()).toBeNull();
  await waitFor(() =>
    expect(bodies("POST /api/v1/auth/app/logout")).toEqual([
      { refresh_token: "refresh-1" },
    ]),
  );
});

test("an account of your own has no Leave the demo on Home", async () => {
  api();
  await renderHome();
  expect(await screen.findByText("Hello, Sam")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Leave the demo" })).toBeNull();
});
