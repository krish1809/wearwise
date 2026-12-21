import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Alert as NativeAlert } from "react-native";

import Trips from "../../app/trips";
import TripPage from "../../app/trips/[id]";
import NewTrip from "../../app/trips/new";
import { resetSession, startSession } from "../auth/session";
import { toast } from "../components";
import { useWeek } from "../home/today";
import { dayLabel, daysBetween, todayIso } from "../lib/dates";
import { json, network } from "../test/network";
import { REFERENCE } from "../test/profileData";
import { renderThemed } from "../test/render";
import type { Trip } from "../trips/trips";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockFocused = true;
jest.mock("expo-router", () => ({
  useRouter: () => ({ ...mockRouter, canGoBack: () => true }),
  useLocalSearchParams: () => ({ id: "t1" }),
  useNavigation: () => ({ isFocused: () => mockFocused }),
}));

const LIST = "GET /api/v1/trips";
const CREATE = "POST /api/v1/trips";
const ONE = "GET /api/v1/trips/t1";
const PACKED = "POST /api/v1/trips/t1/packed";
const REPLAN = "POST /api/v1/trips/t1/replan";
const DELETE = "DELETE /api/v1/trips/t1";
const PLAN = "GET /api/v1/plan";
const PUNE = {
  label: "Pune, Maharashtra, India",
  latitude: 18.52,
  longitude: 73.86,
};

function inDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return todayIso(date);
}

function item(id: string, slot: string, display_name: string) {
  return {
    id,
    display_name,
    category_id: slot,
    slot,
    color_primary: "navy",
    color_hex: null,
    status: "available",
    archived: false,
    photo: null,
  };
}

const SHIRT = item("i1", "top", "White shirt");
const CHINOS = item("i2", "bottom", "Beige chinos");

function trip(packed: string[] = [], overrides: Partial<Trip> = {}): Trip {
  return {
    id: "t1",
    destination: PUNE.label,
    start_date: todayIso(),
    end_date: inDays(1),
    days: [
      {
        day: todayIso(),
        occasion_id: "college",
        weather: { source: "forecast", feels_like: 28, rain_chance: 10 },
        pieces: [
          { slot: "top", core: true, item: SHIRT },
          { slot: "bottom", core: true, item: CHINOS },
        ],
        reasons: ["One", "Two", "Three"].map((text) => ({
          code: text,
          kind: "positive",
          text,
        })),
        score: 0.8,
        missing: [],
      },
      {
        day: inDays(1),
        occasion_id: "college",
        weather: { source: "season", feels_like: null, rain_chance: null },
        pieces: [],
        reasons: [],
        score: null,
        missing: ["No clean footwear."],
      },
    ],
    items: [SHIRT, CHINOS].map((one) => ({
      item: one,
      packed: packed.includes(one.id),
    })),
    basics: { socks: 2, innerwear: 2 },
    engine_version: "1.1",
    created_at: "2026-12-21T10:00:00Z",
    ...overrides,
  } as Trip;
}

function api(overrides: Parameters<typeof network>[0] = {}) {
  return network({
    "GET /api/v1/reference": () => json(200, REFERENCE),
    "GET /api/v1/places": () => json(200, [PUNE]),
    [LIST]: () =>
      json(200, [
        {
          id: "t1",
          destination: PUNE.label,
          start_date: todayIso(),
          end_date: inDays(1),
          item_count: 2,
        },
      ]),
    [ONE]: () => json(200, trip()),
    [PLAN]: () => json(200, { start: todayIso(), days: [] }),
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

/** My Week, which stays open behind the page as the tabs do. */
function Behind() {
  useWeek(todayIso());
  return null;
}

const press = async (name: string | RegExp) =>
  fireEvent.press(await screen.findByRole("button", { name }));

/** Find Pune, and dress for college. */
async function fillIn() {
  await fireEvent.changeText(await screen.findByLabelText("Where to"), "Pune");
  await press("Find");
  await fireEvent.press(await screen.findByRole("radio", { name: PUNE.label }));
  await press(/^What the days are mostly for: /);
  await fireEvent.press(
    screen.getByRole("radio", { name: "College / everyday" }),
  );
}

beforeEach(() => {
  resetSession();
  mockFocused = true;
  jest.clearAllMocks();
});
afterEach(() => jest.restoreAllMocks());

test("lists the trips, and each opens its page", async () => {
  api();
  await renderSignedIn(<Trips />);

  await press(`${PUNE.label}, Today to Tomorrow, 2 items`);
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: "/trips/[id]",
    params: { id: "t1" },
  });
  await press("Plan a trip");
  expect(mockRouter.push).toHaveBeenCalledWith("/trips/new");
});

test("with no trips, says what one is for; a failed load can be tried again", async () => {
  let failed = false;
  api({
    [LIST]: () => {
      if (failed) return json(200, []);
      failed = true;
      return json(500, {});
    },
  });
  await renderSignedIn(<Trips />);

  expect(await screen.findByText("Couldn't load your trips")).toBeOnTheScreen();
  await press("Try again");
  expect(await screen.findByText("No trips yet")).toBeOnTheScreen();
});

test("plans a trip with one day that's different, and opens its list", async () => {
  const other = { ...REFERENCE.occasions[0], id: "wedding", name: "Wedding" };
  const { bodies } = api({
    "GET /api/v1/reference": () =>
      json(200, {
        ...REFERENCE,
        occasions: [...REFERENCE.occasions, other],
      }),
    [CREATE]: () => json(201, trip()),
  });
  await renderSignedIn(<NewTrip />);
  await fillIn();
  // A trip of one day has no other days to differ from.
  expect(screen.queryByText(/^A day that's different/)).toBeNull();
  await fireEvent.changeText(screen.getByTestId("trip-until"), inDays(2));

  await press(/^A day that's different/);
  for (const day of [inDays(1), inDays(2)]) {
    await press(`Occasion for ${dayLabel(day)}: Same as the rest`);
    await fireEvent.press(screen.getByRole("radio", { name: other.name }));
  }
  // Coming home a day earlier leaves that day's occasion out.
  await fireEvent.changeText(screen.getByTestId("trip-until"), inDays(1));
  await press("Make the packing list");

  await waitFor(() =>
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: "/trips/[id]",
      params: { id: "t1" },
    }),
  );
  expect(bodies(CREATE)).toEqual([
    {
      destination: PUNE.label,
      latitude: PUNE.latitude,
      longitude: PUNE.longitude,
      start_date: todayIso(),
      end_date: inDays(1),
      occasion_id: "college",
      day_occasions: { [inDays(1)]: other.id },
    },
  ]);
});

test("says what's missing before sending anything", async () => {
  const { bodies } = api();
  await renderSignedIn(<NewTrip />);
  await press("Make the packing list");

  expect(
    await screen.findByText("Find the place you're going to."),
  ).toBeOnTheScreen();
  expect(
    screen.getByText("Choose what the days are mostly for."),
  ).toBeOnTheScreen();
  expect(bodies(CREATE)).toEqual([]);
});

test.each([
  ["trip-from", inDays(-1), /from today on/],
  ["trip-until", "2026-02-30", /^Write a day, as year-month-day\.$/],
  ["trip-until", inDays(-1), "The trip ends before it starts."],
  ["trip-until", inDays(14), "Plan up to 14 days at a time."],
])("%s can't be %s", async (field, day, message) => {
  const { bodies } = api();
  await renderSignedIn(<NewTrip />);
  await fillIn();
  await fireEvent.changeText(screen.getByTestId(field), day);
  await press("Make the packing list");

  expect(await screen.findByText(message)).toBeOnTheScreen();
  expect(bodies(CREATE)).toEqual([]);
});

test("fourteen days is allowed, and the API's own reason is shown", async () => {
  const { bodies } = api({
    [CREATE]: () =>
      json(422, {
        error: {
          code: "invalid_input",
          message: "Check the highlighted fields.",
          fields: { end_date: "The API's reason." },
        },
      }),
  });
  await renderSignedIn(<NewTrip />);
  await fillIn();
  await fireEvent.changeText(screen.getByTestId("trip-until"), inDays(13));
  await press("Make the packing list");

  expect(await screen.findByText("The API's reason.")).toBeOnTheScreen();
  expect(bodies(CREATE)).toHaveLength(1);
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

test("days run from the first to the last, across a month's end", () => {
  expect(daysBetween("2026-12-30", "2027-01-02", 15)).toEqual([
    "2026-12-30",
    "2026-12-31",
    "2027-01-01",
    "2027-01-02",
  ]);
  expect(daysBetween("2026-12-30", "2026-12-29", 15)).toEqual([]);
  expect(daysBetween("2026-12", "2026-12-29", 15)).toEqual([]);
  expect(daysBetween("2026-12-01", "9999-12-31", 15)).toHaveLength(15);
});

test("shows what to pack and each day's outfit, or why it has none", async () => {
  api();
  await renderSignedIn(<TripPage />);

  expect(
    await screen.findByRole("header", { name: PUNE.label }),
  ).toBeOnTheScreen();
  expect(screen.getByText("Today to Tomorrow · 2 days")).toBeOnTheScreen();
  expect(screen.getByText("White shirt and beige chinos")).toBeOnTheScreen();
  expect(screen.getByText("Two")).toBeOnTheScreen();
  expect(screen.queryByText("Three")).toBeNull();
  expect(screen.getByText("No clean footwear.")).toBeOnTheScreen();
  expect(screen.getByText("Socks: 2 pairs")).toBeOnTheScreen();
  expect(
    screen.getByLabelText(/^Feels like 28°, 10% chance of rain \(Forecast\)$/),
  ).toBeOnTheScreen();
});

test("packs one piece, then everything, then unpacks it all; the plan hears", async () => {
  let packed: string[] = [];
  const { bodies, sent } = api({
    [PACKED]: (body) => {
      const sentBody = body as { item_ids: string[]; packed: boolean };
      packed = sentBody.packed
        ? [...new Set([...packed, ...sentBody.item_ids])]
        : packed.filter((id) => !sentBody.item_ids.includes(id));
      return json(200, trip(packed));
    },
  });
  await renderSignedIn(
    <>
      <Behind />
      <TripPage />
    </>,
  );
  await fireEvent.press(
    await screen.findByRole("checkbox", { name: "White shirt" }),
  );
  await waitFor(() =>
    expect(screen.getByRole("checkbox", { name: "White shirt" })).toBeChecked(),
  );
  expect(
    screen.getByRole("checkbox", { name: "Beige chinos" }),
  ).not.toBeChecked();
  await waitFor(() =>
    expect(sent.filter((s) => s.route === PLAN)).toHaveLength(2),
  );

  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Mark all packed" }),
    ).toBeEnabled(),
  );
  await press("Mark all packed");
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Unpack all" })).toBeEnabled(),
  );
  await press("Unpack all");
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Mark all packed" }),
    ).toBeEnabled(),
  );
  expect(bodies(PACKED)).toEqual([
    { item_ids: ["i1"], packed: true },
    { item_ids: ["i1", "i2"], packed: true },
    { item_ids: ["i1", "i2"], packed: false },
  ]);
});

test("a tick that can't be saved says why and stays off", async () => {
  const said = jest.spyOn(toast, "error");
  api({ [PACKED]: () => json(500, {}) });
  await renderSignedIn(<TripPage />);
  await fireEvent.press(
    await screen.findByRole("checkbox", { name: "White shirt" }),
  );

  await waitFor(() => expect(said).toHaveBeenCalledTimes(1));
  expect(
    screen.getByRole("checkbox", { name: "White shirt" }),
  ).not.toBeChecked();
});

test("planning it again shows the new list", async () => {
  const said = jest.spyOn(toast, "success");
  api({
    [REPLAN]: () =>
      json(
        200,
        trip([], {
          items: [{ item: item("i3", "top", "Blue polo"), packed: false }],
        } as never),
      ),
  });
  await renderSignedIn(<TripPage />);
  await press("Plan it again");

  expect(
    await screen.findByRole("checkbox", { name: "Blue polo" }),
  ).toBeOnTheScreen();
  expect(screen.queryByRole("checkbox", { name: "White shirt" })).toBeNull();
  await waitFor(() =>
    expect(said).toHaveBeenCalledWith("Packing list updated"),
  );
});

test("deletes a trip only after asking, then goes back", async () => {
  const dialog = jest.spyOn(NativeAlert, "alert").mockImplementation();
  const { bodies } = api({
    [DELETE]: () => new Response(null, { status: 204 }),
  });
  await renderSignedIn(<TripPage />);
  await press("Delete trip");
  expect(dialog.mock.calls[0][0]).toBe("Delete this trip?");
  expect(bodies(DELETE)).toHaveLength(0);

  await act(async () =>
    dialog.mock.calls[0][2]!.find((b) => b.text === "Delete trip")!.onPress!(),
  );
  await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
  expect(bodies(DELETE)).toHaveLength(1);
});

test("a trip made or deleted after they left doesn't move them", async () => {
  const dialog = jest.spyOn(NativeAlert, "alert").mockImplementation();
  const said = jest.spyOn(toast, "success");
  api({
    [CREATE]: () => json(201, trip()),
    [DELETE]: () => new Response(null, { status: 204 }),
  });
  mockFocused = false;
  await renderSignedIn(<NewTrip />);
  await fillIn();
  await press("Make the packing list");
  await waitFor(() => expect(said).toHaveBeenCalledWith("Packing list ready"));
  await screen.unmount();

  await renderSignedIn(<TripPage />);
  await press("Delete trip");
  await act(async () =>
    dialog.mock.calls[0][2]!.find((b) => b.text === "Delete trip")!.onPress!(),
  );
  await waitFor(() => expect(said).toHaveBeenCalledWith("Trip deleted"));
  expect(mockRouter.replace).not.toHaveBeenCalled();
  expect(mockRouter.back).not.toHaveBeenCalled();
});

test("a trip that's gone says so", async () => {
  api({
    [ONE]: () =>
      json(404, {
        error: {
          code: "trip_not_found",
          message: "That trip doesn't exist.",
          fields: {},
        },
      }),
  });
  await renderSignedIn(<TripPage />);
  expect(await screen.findByText("That trip doesn't exist")).toBeOnTheScreen();
});

test("a place being changed is picked before the trip is made", async () => {
  const { bodies } = api({ [CREATE]: () => json(201, trip()) });
  await renderSignedIn(<NewTrip />);
  await fillIn();
  await press("Change");
  await fireEvent.changeText(screen.getByLabelText("Where to"), "Goa");
  await press("Make the packing list");

  expect(
    await screen.findByText(/^Find the new place and choose it/),
  ).toBeOnTheScreen();
  expect(bodies(CREATE)).toEqual([]);

  await press("Cancel");
  await press("Make the packing list");
  await waitFor(() => expect(bodies(CREATE)).toHaveLength(1));
});

test("the next piece can be ticked while the other screens catch up", async () => {
  let packed = false;
  api({
    [PACKED]: () => {
      packed = true;
      return json(200, trip(["i1"]));
    },
    // The plan never answers after packing.
    [PLAN]: () =>
      packed
        ? new Promise<Response>(() => undefined)
        : json(200, { start: todayIso(), days: [] }),
  });
  await renderSignedIn(
    <>
      <Behind />
      <TripPage />
    </>,
  );
  await fireEvent.press(
    await screen.findByRole("checkbox", { name: "White shirt" }),
  );

  await waitFor(() =>
    expect(screen.getByRole("checkbox", { name: "White shirt" })).toBeChecked(),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("checkbox", { name: "Beige chinos" }),
    ).toBeEnabled(),
  );
});

test("a piece that isn't available to pack is named", async () => {
  const said = jest.spyOn(toast, "error");
  api({ [PACKED]: () => json(200, trip(["i1"])) });
  await renderSignedIn(<TripPage />);
  await press("Mark all packed");

  await waitFor(() =>
    expect(said).toHaveBeenCalledWith("Not available to pack: Beige chinos."),
  );
  expect(said).toHaveBeenCalledTimes(1);
});
