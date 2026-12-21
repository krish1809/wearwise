import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";

import MyWeek from "../../app/(tabs)/week";
import { resetSession, startSession } from "../auth/session";
import { toast } from "../components";
import { dayLabel, isTodayOrLater, todayIso } from "../lib/dates";
import { json, network } from "../test/network";
import { makeProfile, REFERENCE } from "../test/profileData";
import { renderThemed } from "../test/render";
import { type PlanDay, weekdayOf } from "../week/week";

const mockPush = jest.fn();
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    useFocusEffect: (run: () => void) => useEffect(run, [run]),
    useRouter: () => ({ push: mockPush }),
  };
});

/** The day `days` from now, as the API writes it. */
function inDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return todayIso(date);
}

const TODAY = todayIso();
const TOMORROW = inDays(1);
const PLAN = "GET /api/v1/plan";
const GENERATE = "POST /api/v1/plan/generate";
const CHANGE = `PATCH /api/v1/plan/days/${TODAY}`;
const OPTIONS = `GET /api/v1/plan/days/${TODAY}/options`;
const WEAR = `POST /api/v1/plan/days/${TODAY}/wear`;
const EVENTS = "GET /api/v1/events";
const NAME = "White shirt, beige chinos and brown loafers";

function piece(id: string, slot: string, display_name: string) {
  return {
    slot,
    core: true,
    item: {
      id,
      display_name,
      category_id: slot,
      slot,
      color_primary: "navy",
      color_hex: null,
      status: "available",
      archived: false,
      photo: null,
    },
  };
}

function makeDay(overrides: Partial<PlanDay> = {}): PlanDay {
  return {
    day: TODAY,
    occasion_id: "college",
    occasion_source: "usual",
    events: [],
    weather: { source: "forecast", feels_like: 29.6, rain_chance: 40 },
    pieces: [
      piece("shirt", "top", "White shirt"),
      piece("chinos", "bottom", "Beige chinos"),
      piece("loafers", "footwear", "Brown loafers"),
    ],
    reasons: [
      { code: "a", kind: "positive", text: "The same level of dress." },
    ],
    score: 0.82,
    missing: [],
    locked: false,
    worn: false,
    outdated: false,
    stale: false,
    unavailable: [],
    ...overrides,
  };
}

const EMPTY = { pieces: [], reasons: [], score: null };

const week = (...days: PlanDay[]) =>
  json(200, {
    start: TODAY,
    days,
    laundry_weekday: null,
    engine_version: "test",
  });

function api(overrides: Parameters<typeof network>[0] = {}) {
  return network({
    "GET /api/v1/reference": () => json(200, REFERENCE),
    "GET /api/v1/profile": () =>
      json(200, makeProfile({ occasion_ids: ["college"] })),
    [PLAN]: () => week(makeDay()),
    [EVENTS]: () => json(200, []),
    ...overrides,
  });
}

async function renderWeek() {
  await startSession({ access_token: "access-1", refresh_token: "refresh-1" });
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  await renderThemed(
    <QueryClientProvider client={client}>
      <MyWeek />
    </QueryClientProvider>,
  );
}

const press = async (name: string) =>
  fireEvent.press(await screen.findByRole("button", { name }));

beforeEach(() => {
  resetSession();
  jest.clearAllMocks();
});

test("each day shows its weather, usual occasion, outfit and reasons", async () => {
  api({
    [PLAN]: () =>
      week(makeDay(), makeDay({ day: TOMORROW }), makeDay({ day: inDays(2) })),
  });
  await renderWeek();

  for (const title of ["Today", "Tomorrow", dayLabel(inDays(2))])
    expect(
      await screen.findByRole("header", { name: title }),
    ).toBeOnTheScreen();
  expect(
    screen.getAllByLabelText("Feels like 30°, 40% chance of rain (Forecast)"),
  ).toHaveLength(3);
  expect(
    screen.getByRole("button", {
      name: "Occasion for Today: Usual: College / everyday",
    }),
  ).toBeOnTheScreen();
  expect(screen.getAllByText(NAME)).toHaveLength(3);
  // Only today or earlier can have been worn.
  expect(screen.getAllByRole("button", { name: "I wore this" })).toHaveLength(
    1,
  );
});

test("the week is planned, and planned again", async () => {
  const { bodies } = api({
    [PLAN]: () => week(makeDay(EMPTY)),
    [GENERATE]: () => week(makeDay()),
  });
  await renderWeek();

  expect(await screen.findByText("Not planned yet.")).toBeOnTheScreen();
  await press("Plan my week");

  expect(await screen.findByText(NAME)).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Plan again" })).toBeOnTheScreen();
  expect(bodies(GENERATE)).toEqual([{ start: TODAY }]);
});

test("a day is locked, and given another occasion or its usual one", async () => {
  const { bodies } = api({
    [CHANGE]: (body) => {
      const change = body as { locked?: boolean; occasion_id?: string | null };
      return json(
        200,
        makeDay({
          locked: change.locked ?? false,
          ...(change.occasion_id && { occasion_source: "chosen" }),
        }),
      );
    },
  });
  await renderWeek();

  await press("Lock Today");
  await screen.findByRole("button", { name: "Unlock Today" });
  await press("Occasion for Today: Usual: College / everyday");
  await fireEvent.press(
    screen.getByRole("radio", { name: "College / everyday" }),
  );
  await press("Occasion for Today: College / everyday");
  await fireEvent.press(
    screen.getByRole("radio", { name: "Usual: College / everyday" }),
  );

  await waitFor(() =>
    expect(bodies(CHANGE)).toEqual([
      { locked: true },
      { occasion_id: "college" },
      { occasion_id: null },
    ]),
  );
});

test("swapping puts another outfit on the day and says it's locked", async () => {
  const other = [
    piece("polo", "top", "Navy polo"),
    piece("jeans", "bottom", "Blue jeans"),
    piece("loafers", "footwear", "Brown loafers"),
  ];
  let refused = false;
  const { bodies } = api({
    [OPTIONS]: () =>
      json(200, [
        {
          item_ids: ["polo", "jeans", "loafers"],
          pieces: other,
          reasons: [],
          score: 0.7,
        },
      ]),
    [CHANGE]: () => {
      if (refused) return json(200, makeDay({ pieces: other, locked: true }));
      refused = true;
      return json(422, {
        error: { code: "plan_invalid", message: "That doesn't fit any more." },
      });
    },
  });
  await renderWeek();

  await press("Swap the outfit for Today");
  expect(
    screen.getByRole("header", { name: "Other outfits for today" }),
  ).toBeOnTheScreen();
  const wear = "Wear Navy polo, blue jeans and brown loafers";
  await press(wear);
  // Refused: the sheet stays and says why.
  expect(await screen.findByRole("alert")).toHaveAccessibleName(
    "That doesn't fit any more.",
  );
  await press(wear);

  await screen.findByRole("button", { name: "Unlock Today" });
  expect(screen.queryByRole("button", { name: wear })).toBeNull();
  expect(
    screen.getByText("Navy polo, blue jeans and brown loafers"),
  ).toBeOnTheScreen();
  expect(bodies(CHANGE)[1]).toEqual({ item_ids: ["polo", "jeans", "loafers"] });
  expect(toast.success).toHaveBeenCalledWith(
    "Swapped. The day is locked, so planning again keeps it.",
  );
});

test("a day with nothing else to wear says so", async () => {
  api({ [OPTIONS]: () => json(200, []) });
  await renderWeek();

  await press("Swap the outfit for Today");

  expect(
    await screen.findByLabelText(/Nothing else fits this day/),
  ).toBeOnTheScreen();
});

test("wearing the plan marks the day, which can't be changed after that", async () => {
  let worn = false;
  api({
    [PLAN]: () => week(makeDay({ worn })),
    [WEAR]: () => {
      worn = true;
      return json(201, makeDay({ worn }));
    },
  });
  await renderWeek();

  await press("I wore this");

  expect(await screen.findByRole("button", { name: "Worn" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Lock Today" })).toBeDisabled();
  expect(
    screen.queryByRole("button", { name: "Swap the outfit for Today" }),
  ).toBeNull();
});

test("a day says why it's empty, and what's wrong with its outfit", async () => {
  api({
    [PLAN]: () =>
      week(
        makeDay({ ...EMPTY, missing: ["You have no shoes yet."] }),
        makeDay({
          day: TOMORROW,
          outdated: true,
          stale: true,
          unavailable: ["White shirt"],
        }),
      ),
  });
  await renderWeek();

  expect(
    await screen.findByLabelText("You have no shoes yet."),
  ).toBeOnTheScreen();
  expect(
    screen.getByText(/Planned for a different occasion/),
  ).toBeOnTheScreen();
  expect(screen.getByText(/deleted or archived since/)).toBeOnTheScreen();
  expect(
    screen.getByText("Not available right now: White shirt."),
  ).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Lock Today" })).toBeDisabled();
});

test("the usual week is saved, and the plan follows it", async () => {
  const none = makeDay({
    ...EMPTY,
    occasion_id: null,
    occasion_source: "none",
  });
  const { bodies, sent } = api({
    "GET /api/v1/profile": () =>
      json(200, makeProfile({ weekday_occasions: { "0": "college" } })),
    [PLAN]: () => week(none),
    "PATCH /api/v1/profile": () => json(200, makeProfile()),
  });
  await renderWeek();

  expect(
    await screen.findByLabelText(/Set your usual week first/),
  ).toBeOnTheScreen();
  await press("Your usual week");
  await press("Monday: College / everyday");
  await fireEvent.press(screen.getByRole("radio", { name: "Nothing usual" }));
  await press("Friday: Nothing usual");
  await fireEvent.press(
    screen.getByRole("radio", { name: "College / everyday" }),
  );
  await press("Laundry day: No fixed day");
  await fireEvent.press(screen.getByRole("radio", { name: "Sunday" }));
  const asked = () => sent.filter((s) => s.route === PLAN).length;
  const before = asked();
  await press("Save your usual week");

  await waitFor(() => expect(asked()).toBe(before + 1));
  expect(bodies("PATCH /api/v1/profile")).toEqual([
    { weekday_occasions: { "4": "college" }, laundry_weekday: 6 },
  ]);
  expect(screen.queryByRole("header", { name: "Your usual week" })).toBeNull();
});

test("an event needs a name, a day from today on and an occasion", async () => {
  const { bodies } = api({
    "POST /api/v1/events": () => json(201, { id: "e1" }),
  });
  await renderWeek();

  await press("Add an event");
  await fireEvent.changeText(screen.getByLabelText("Day"), inDays(-1));
  await press("Add event");
  expect(screen.getByText("Give the event a name.")).toBeOnTheScreen();
  expect(screen.getByText(/Write a day from today on/)).toBeOnTheScreen();
  expect(screen.getByText("Choose how dressy it is.")).toBeOnTheScreen();
  expect(bodies("POST /api/v1/events")).toHaveLength(0);

  await fireEvent.changeText(screen.getByLabelText("Name"), " Asha's wedding ");
  await fireEvent.changeText(screen.getByLabelText("Day"), TOMORROW);
  await press("Occasion: not chosen");
  await fireEvent.press(
    screen.getByRole("radio", { name: "College / everyday" }),
  );
  await press("Add event");

  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith("Event added"),
  );
  expect(bodies("POST /api/v1/events")).toEqual([
    { title: "Asha's wedding", day: TOMORROW, occasion_id: "college" },
  ]);
});

test("coming events are listed and can be deleted", async () => {
  let events = [
    {
      id: "e1",
      day: TOMORROW,
      title: "Interview",
      occasion_id: "college",
      note: null,
    },
  ];
  api({
    [EVENTS]: () => json(200, events),
    "DELETE /api/v1/events/e1": () => {
      events = [];
      return new Response(null, { status: 204 });
    },
  });
  await renderWeek();

  expect(
    await screen.findByText("Tomorrow · College / everyday"),
  ).toBeOnTheScreen();
  await press("Delete Interview");

  await waitFor(() => expect(screen.queryByText("Interview")).toBeNull());
});

test("a change that fails says why and leaves the day alone", async () => {
  api({
    [CHANGE]: () =>
      json(500, { error: { code: "internal", message: "Something broke." } }),
  });
  await renderWeek();

  await press("Lock Today");

  await waitFor(() =>
    expect(toast.error).toHaveBeenCalledWith("Something broke."),
  );
  expect(screen.getByRole("button", { name: "Lock Today" })).toBeEnabled();
});

test("a week that can't load can be tried again", async () => {
  let down = true;
  api({
    [PLAN]: () =>
      down
        ? json(500, { error: { code: "internal", message: "Server down." } })
        : week(makeDay()),
  });
  await renderWeek();

  expect(await screen.findByText("Couldn't load your week")).toBeOnTheScreen();
  down = false;
  await press("Try again");

  expect(await screen.findByText(NAME)).toBeOnTheScreen();
});

test("days are counted as the API counts them", () => {
  expect(weekdayOf("2026-12-21")).toBe(0);
  expect(weekdayOf("2026-12-27")).toBe(6);
  expect(
    [inDays(-1), TODAY, TOMORROW, "2030-02-30", "soon"].map((day) =>
      isTodayOrLater(day),
    ),
  ).toEqual([false, true, true, false, false]);
});

test("My Week opens the laundry", async () => {
  api();
  await renderWeek();

  await fireEvent.press(await screen.findByRole("button", { name: "Laundry" }));
  expect(mockPush).toHaveBeenCalledWith("/laundry");
});

test("My Week opens the trips", async () => {
  api();
  await renderWeek();

  await fireEvent.press(await screen.findByRole("button", { name: "Trips" }));
  expect(mockPush).toHaveBeenCalledWith("/trips");
});
