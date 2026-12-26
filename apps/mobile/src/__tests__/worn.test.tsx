import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Alert as NativeAlert } from "react-native";

import WearLogPage from "../../app/worn";
import LogItems from "../../app/worn/new";
import { resetSession, startSession } from "../auth/session";
import { toast } from "../components";
import { todayIso } from "../lib/dates";
import { useWeek } from "../home/today";
import { MarkWorn } from "../outfits/MarkWorn";
import type { WearLog } from "../outfits/outfits";
import type { Reference } from "../profile/profile";
import { json, network } from "../test/network";
import { REFERENCE } from "../test/profileData";
import { renderThemed } from "../test/render";
import { WearLogList } from "../worn/WearLogList";

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  dismissTo: jest.fn(),
};
let mockFocused = true;
jest.mock("expo-router", () => ({
  useRouter: () => ({ ...mockRouter, canGoBack: () => true }),
  useNavigation: () => ({ isFocused: () => mockFocused }),
}));

const LIST = "GET /api/v1/wear-logs";
const LOG = "POST /api/v1/wear-logs";
const ITEMS = "GET /api/v1/items";
const ONE = "/api/v1/wear-logs/w1";

function daysAgo(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return todayIso(date);
}

function item(id: string, display_name: string) {
  return {
    id,
    display_name,
    category_id: id,
    slot: "top",
    color_primary: "navy",
    color_hex: null,
    status: "available",
    archived: false,
    photo: null,
  };
}

function piece(name: string, removed = false) {
  return {
    slot: "top",
    name,
    removed,
    item: removed ? null : item(name, name),
  };
}

function wear(overrides: Partial<WearLog> = {}): WearLog {
  return {
    id: "w1",
    worn_on: todayIso(),
    outfit_id: "o1",
    outfit_name: "Office Monday",
    occasion_id: null,
    note: null,
    pieces: [piece("White shirt"), piece("Navy chinos")],
    ...overrides,
  } as WearLog;
}

const logs = (list: WearLog[], next_cursor: string | null = null) =>
  json(200, { logs: list, next_cursor });

function api(overrides: Parameters<typeof network>[0] = {}) {
  return network({
    "GET /api/v1/reference": () => json(200, REFERENCE),
    [LIST]: () => logs([wear()]),
    [ITEMS]: () =>
      json(200, {
        items: [item("i1", "White shirt"), item("i2", "Navy chinos")],
        next_cursor: null,
        total: 2,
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
}

/** Press the named choice in the system dialog that's showing. */
async function choose(dialog: jest.SpyInstance, text: string) {
  const buttons = dialog.mock.calls[0][2] as {
    text: string;
    onPress?: () => void;
  }[];
  await act(async () => buttons.find((b) => b.text === text)?.onPress?.());
}

beforeEach(() => {
  resetSession();
  mockFocused = true;
  jest.clearAllMocks();
});
afterEach(() => jest.restoreAllMocks());

test("groups wears by day, newest first, and opens a worn outfit", async () => {
  api({
    [LIST]: () =>
      logs([
        wear(),
        wear({
          id: "w2",
          outfit_id: null,
          outfit_name: null,
          occasion_id: "college",
          note: "Rainy",
        }),
        wear({ id: "w3", worn_on: daysAgo(1), outfit_name: "Friday look" }),
      ]),
  });
  await renderSignedIn(<WearLogPage />);

  expect(await screen.findByText("Office Monday")).toBeOnTheScreen();
  expect(screen.getAllByText(/^(Today|Yesterday)$/)).toHaveLength(2);
  expect(screen.getByText("White shirt and navy chinos")).toBeOnTheScreen();
  expect(screen.getByText(/ · Rainy$/)).toBeOnTheScreen();
  expect(screen.getAllByText("2 pieces")).toHaveLength(2);
  // Loose items have no outfit to open.
  expect(screen.getAllByText("Open outfit")).toHaveLength(2);

  await fireEvent.press(screen.getByLabelText("Open Office Monday"));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: "/outfit/[id]",
    params: { id: "o1" },
  });
});

test("shows five pieces and counts the rest, and says all of them out loud", async () => {
  const names = ["A", "B", "C", "D", "E", "F", "G"];
  api({
    [LIST]: () =>
      logs([wear({ pieces: names.map((n) => piece(n, n === "B")) as never })]),
  });
  await renderSignedIn(<WearLogPage />);

  expect(await screen.findByText("+2")).toBeOnTheScreen();
  expect(
    screen.getByLabelText("Worn: A, b (deleted), c, d, e, f and g"),
  ).toBeOnTheScreen();
});

test("asks for earlier days when they're wanted", async () => {
  const { fetch } = api({
    [LIST]: (_body, url) =>
      url.includes("cursor=c2")
        ? logs([wear({ id: "w9", worn_on: daysAgo(1), outfit_name: "Older" })])
        : logs([wear()], "c2"),
  });
  await renderSignedIn(<WearLogPage />);

  await fireEvent.press(await screen.findByText("Show earlier days"));

  expect(await screen.findByText("Older")).toBeOnTheScreen();
  expect(screen.getByText("Office Monday")).toBeOnTheScreen();
  expect(screen.queryByText("Show earlier days")).toBeNull();
  expect(
    fetch.mock.calls.filter(([r]) => r.url.includes("cursor=c2")),
  ).toHaveLength(1);
});

test("with nothing logged, points to the outfits and to logging items", async () => {
  api({ [LIST]: () => logs([]) });
  await renderSignedIn(<WearLogPage />);

  expect(await screen.findByText("Nothing logged yet")).toBeOnTheScreen();
  await fireEvent.press(screen.getByText("Choose an outfit"));
  expect(mockRouter.dismissTo).toHaveBeenCalledWith("/outfits");
  await fireEvent.press(screen.getByText("Log what you wore"));
  expect(mockRouter.push).toHaveBeenCalledWith("/worn/new");
});

test("a failed load offers another try", async () => {
  let failed = false;
  api({
    [LIST]: () => {
      if (failed) return logs([wear()]);
      failed = true;
      return json(500, {});
    },
  });
  await renderSignedIn(<WearLogPage />);

  expect(
    await screen.findByText("Couldn't load the wear log"),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByText("Try again"));
  expect(await screen.findByText("Office Monday")).toBeOnTheScreen();
});

test("an outfit's page asks only for its own wears, and doesn't link to itself", async () => {
  const { fetch } = api();
  await renderSignedIn(
    <WearLogList
      outfitId="o1"
      reference={REFERENCE as Reference}
      empty={null}
    />,
  );

  expect(await screen.findByText("Office Monday")).toBeOnTheScreen();
  expect(fetch.mock.calls[0][0].url).toContain("outfit_id=o1");
  expect(screen.queryByText("Open outfit")).toBeNull();
});

test("changes the day, occasion and note of a wear", async () => {
  const saved = jest.spyOn(toast, "success");
  let note: string | null = "Rainy";
  const { bodies } = api({
    [LIST]: () => logs([wear({ occasion_id: "college", note })]),
    [`PATCH ${ONE}`]: () => {
      note = "Windy";
      return json(200, wear());
    },
  });
  await renderSignedIn(<WearLogPage />);
  await fireEvent.press(
    await screen.findByLabelText("Edit Office Monday, worn today"),
  );

  // A day that hasn't come is caught before it's sent.
  await fireEvent.changeText(screen.getByTestId("wear-day"), daysAgo(-1));
  await fireEvent.press(screen.getByText("Save"));
  expect(
    screen.getByText("Write a day up to today, as year-month-day."),
  ).toBeOnTheScreen();
  expect(bodies(`PATCH ${ONE}`)).toEqual([]);

  await fireEvent.changeText(screen.getByTestId("wear-day"), daysAgo(2));
  await fireEvent.changeText(screen.getByTestId("wear-note"), " Windy ");
  await fireEvent.press(screen.getByLabelText(/^Occasion \(optional\): /));
  await fireEvent.press(await screen.findByText("None"));
  await fireEvent.press(screen.getByText("Save"));

  await waitFor(() => expect(saved).toHaveBeenCalledWith("Wear log saved"));
  expect(bodies(`PATCH ${ONE}`)).toEqual([
    { worn_on: daysAgo(2), occasion_id: null, note: "Windy" },
  ]);
  expect(screen.queryByText("Edit this wear")).toBeNull();
  expect(await screen.findByText(/Windy$/)).toBeOnTheScreen();
});

test("keeps the sheet open, with the reason, when a change can't be saved", async () => {
  api({
    [`PATCH ${ONE}`]: () =>
      json(422, {
        error: {
          code: "invalid_input",
          message: "Check the highlighted fields.",
          fields: { worn_on: "Choose a day from 2000 onwards." },
        },
      }),
  });
  await renderSignedIn(<WearLogPage />);
  await fireEvent.press(
    await screen.findByLabelText("Edit Office Monday, worn today"),
  );
  await fireEvent.changeText(screen.getByTestId("wear-day"), "1999-01-01");
  await fireEvent.press(screen.getByText("Save"));

  expect(
    await screen.findByText("Choose a day from 2000 onwards."),
  ).toBeOnTheScreen();
  expect(screen.getByText("Edit this wear")).toBeOnTheScreen();
});

test("deletes a wear only after asking, and frees the day in the plan", async () => {
  const dialog = jest.spyOn(NativeAlert, "alert").mockImplementation();
  const said = jest.spyOn(toast, "success");
  let gone = false;
  let answerPlan = () => undefined as void;
  const planned = new Promise<void>((resolve) => (answerPlan = resolve));
  const { sent } = api({
    [LIST]: () => logs(gone ? [] : [wear()]),
    // The plan answers after the log does, when the entry has already gone.
    "GET /api/v1/plan": async () => {
      if (gone) await planned;
      return json(200, { start: todayIso(), days: [] });
    },
    [`DELETE ${ONE}`]: () => {
      gone = true;
      return new Response(null, { status: 204 });
    },
  });
  // My Week stays open behind the wear log, as the tabs do.
  function Behind() {
    useWeek(todayIso());
    return null;
  }
  await renderSignedIn(
    <>
      <Behind />
      <WearLogPage />
    </>,
  );
  const plans = () => sent.filter((s) => s.route === "GET /api/v1/plan").length;

  await fireEvent.press(
    await screen.findByLabelText("Delete Office Monday, worn today"),
  );
  expect(dialog.mock.calls[0].slice(0, 2)).toEqual([
    "Delete this wear?",
    "Office Monday, today. Wear counts go down by one for each piece.",
  ]);
  expect(gone).toBe(false);
  expect(plans()).toBe(1);

  await choose(dialog, "Delete");
  expect(await screen.findByText("Nothing logged yet")).toBeOnTheScreen();
  expect(plans()).toBe(2);
  await act(async () => answerPlan());
  await waitFor(() => expect(said).toHaveBeenCalledWith("Wear deleted"));
});

test("a wear that can't be deleted stays, with the reason", async () => {
  const dialog = jest.spyOn(NativeAlert, "alert").mockImplementation();
  const said = jest.spyOn(toast, "error");
  api({ [`DELETE ${ONE}`]: () => json(500, {}) });
  await renderSignedIn(<WearLogPage />);
  await fireEvent.press(
    await screen.findByLabelText("Delete Office Monday, worn today"),
  );
  await choose(dialog, "Delete");

  await waitFor(() => expect(said).toHaveBeenCalledTimes(1));
  expect(screen.getByText("Office Monday")).toBeOnTheScreen();
});

test("logs the chosen pieces, and goes back to the log", async () => {
  const said = jest.spyOn(toast, "success");
  const { bodies } = api({ [LOG]: () => json(201, wear()) });
  await renderSignedIn(<LogItems />);

  const shirt = await screen.findByRole("checkbox", { name: "White shirt" });
  await fireEvent.press(shirt);
  await fireEvent.press(screen.getByRole("checkbox", { name: "Navy chinos" }));
  expect(screen.getByText("2 chosen")).toBeOnTheScreen();
  expect(shirt).toBeChecked();
  // Pressing again takes it out.
  await fireEvent.press(shirt);
  expect(screen.getByText("1 chosen")).toBeOnTheScreen();

  await fireEvent.changeText(screen.getByTestId("wear-day"), daysAgo(1));
  await fireEvent.press(screen.getByText("Log what I wore"));

  await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
  expect(bodies(LOG)).toEqual([
    { worn_on: daysAgo(1), item_ids: ["i2"], occasion_id: null, note: null },
  ]);
  expect(said).toHaveBeenCalledWith("Logged 1 piece yesterday");
});

test("a log that ends after they left doesn't move them", async () => {
  const said = jest.spyOn(toast, "success");
  api({ [LOG]: () => json(201, wear()) });
  mockFocused = false;
  await renderSignedIn(<LogItems />);
  await fireEvent.press(
    await screen.findByRole("checkbox", { name: "White shirt" }),
  );
  await fireEvent.press(screen.getByText("Log what I wore"));

  await waitFor(() =>
    expect(said).toHaveBeenCalledWith("Logged 1 piece today"),
  );
  expect(mockRouter.back).not.toHaveBeenCalled();
});

test("says what's missing before sending anything", async () => {
  const { bodies } = api();
  await renderSignedIn(<LogItems />);
  await screen.findByRole("checkbox", { name: "White shirt" });

  await fireEvent.press(screen.getByText("Log what I wore"));

  expect(
    await screen.findByText("Choose at least one item you wore."),
  ).toBeOnTheScreen();
  expect(bodies(LOG)).toEqual([]);
});

test("searches the wardrobe, and keeps what was already chosen", async () => {
  const { bodies } = api({
    [ITEMS]: (_body, url) => {
      const q = new URL(url).searchParams.get("q");
      const items = q
        ? [item("i2", "Navy chinos")]
        : [item("i1", "White shirt")];
      return json(200, { items, next_cursor: null, total: 1 });
    },
    [LOG]: () => json(201, wear()),
  });
  await renderSignedIn(<LogItems />);
  await fireEvent.press(
    await screen.findByRole("checkbox", { name: "White shirt" }),
  );
  await fireEvent.changeText(
    screen.getByLabelText("Search your wardrobe"),
    "chinos",
  );
  await fireEvent.press(
    await screen.findByRole("checkbox", { name: "Navy chinos" }),
  );
  expect(screen.queryByRole("checkbox", { name: "White shirt" })).toBeNull();

  await fireEvent.press(screen.getByText("Log what I wore"));
  await waitFor(() =>
    expect(bodies(LOG)).toEqual([
      expect.objectContaining({ item_ids: ["i1", "i2"] }),
    ]),
  );
});

test("one item can be marked as worn on its own", async () => {
  const { bodies } = api({ [LOG]: () => json(201, wear()) });
  await renderSignedIn(
    <MarkWorn what={{ item_ids: ["i1"] }} wornToday={false} />,
  );
  await fireEvent.press(screen.getByText("I wore this today"));

  await waitFor(() =>
    expect(bodies(LOG)).toEqual([{ worn_on: todayIso(), item_ids: ["i1"] }]),
  );
});

test("something worn today can't be logged for today twice", async () => {
  const { bodies } = api({ [LOG]: () => json(201, { id: "w2" }) });
  await renderSignedIn(<MarkWorn what={{ item_ids: ["i1"] }} wornToday />);
  await fireEvent.press(await screen.findByText("Another day"));
  expect(screen.getByTestId("worn-day")).toHaveDisplayValue(daysAgo(1));

  await fireEvent.changeText(screen.getByTestId("worn-day"), todayIso());
  await fireEvent.press(screen.getByText("Mark as worn"));
  expect(
    await screen.findByText("Already marked as worn today."),
  ).toBeOnTheScreen();
  expect(bodies(LOG)).toEqual([]);

  await fireEvent.changeText(screen.getByTestId("worn-day"), daysAgo(1));
  await fireEvent.press(screen.getByText("Mark as worn"));
  await waitFor(() =>
    expect(bodies(LOG)).toEqual([{ worn_on: daysAgo(1), item_ids: ["i1"] }]),
  );
});

test("a change that fails after Cancel says so", async () => {
  const wrong = jest.spyOn(toast, "error");
  let finish = (_: Response) => {};
  api({
    [`PATCH ${ONE}`]: () =>
      new Promise<Response>((resolve) => (finish = resolve)),
  });
  await renderSignedIn(<WearLogPage />);
  await fireEvent.press(
    await screen.findByLabelText("Edit Office Monday, worn today"),
  );
  await fireEvent.press(screen.getByText("Save"));
  await fireEvent.press(screen.getByText("Cancel"));
  await act(async () =>
    finish(json(500, { error: { code: "internal", message: "Oops." } })),
  );

  await waitFor(() =>
    expect(wrong).toHaveBeenCalledWith(
      "Couldn't save that change to your wear log.",
    ),
  );
});
