import { queryClient } from "../api/query";
import { endSession, resetSession, startSession } from "../auth/session";
import { weekKey } from "../home/today";
import { type WidgetDay, widgetDays } from "../widget/days";
import { startWidget } from "../widget/feed";
import { showDays } from "../widget/TodayWidget";

let mockHasWidgets = true;
jest.mock("expo", () => ({
  ...jest.requireActual("expo"),
  requireOptionalNativeModule: (name: string) =>
    name === "ExpoWidgets"
      ? mockHasWidgets
        ? {}
        : null
      : jest.requireActual("expo").requireOptionalNativeModule(name),
}));
jest.mock("../widget/TodayWidget", () => ({ showDays: jest.fn() }));

const piece = (slot: string, display_name: string, core = true) => ({
  slot,
  core,
  item: { display_name },
});
const day = (iso: string, pieces: unknown[] = [], worn = false) => ({
  day: iso,
  pieces,
  worn,
});
type Week = Parameters<typeof widgetDays>[0];
type Logs = NonNullable<Parameters<typeof widgetDays>[1]>;

const week = (...days: unknown[]) => ({ days }) as unknown as Week;
const logs = (...names: string[]) =>
  ({
    logs: names.length > 0 ? [{ pieces: names.map((name) => ({ name })) }] : [],
  }) as unknown as Logs;

const OUTFIT = [piece("top", "White shirt"), piece("bottom", "Navy chinos")];
const SUNDAY = "2026-12-27";

test("each day says what's planned, what was worn, or that nothing is", () => {
  expect(
    widgetDays(
      week(
        day("2026-12-26", OUTFIT),
        day(SUNDAY, OUTFIT),
        day("2026-12-28", OUTFIT, true),
        day("2026-12-29"),
      ),
      logs(),
      SUNDAY,
    ),
  ).toEqual([
    {
      day: SUNDAY,
      title: expect.stringMatching(/^Sunday.* 27 December: planned$/),
      line: "White shirt and navy chinos",
    },
    {
      day: "2026-12-28",
      title: expect.stringMatching(/: worn$/),
      line: "White shirt and navy chinos",
    },
    {
      day: "2026-12-29",
      title: expect.stringMatching(/^Tuesday.* 29 December$/),
      line: "Nothing planned. Tap to plan your week.",
    },
  ]);
});

test("what was really worn today replaces the plan", () => {
  const [today, tomorrow] = widgetDays(
    week(day(SUNDAY, OUTFIT), day("2026-12-28", OUTFIT)),
    logs("Black tee", "Blue jeans"),
    SUNDAY,
  );
  expect(today.line).toBe("Black tee and blue jeans");
  expect(today.title).toMatch(/: worn$/);
  expect(tomorrow.title).toMatch(/: planned$/);
});

describe("the feed", () => {
  const shown = () => jest.mocked(showDays).mock.calls.map(([days]) => days);
  const lines = (days: WidgetDay[] | undefined) =>
    days?.map(({ line }) => line);
  let stop: () => void;

  beforeEach(async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 27, 9) });
    mockHasWidgets = true;
    await startSession({ access_token: "a", refresh_token: "r" });
    stop = startWidget();
    jest.mocked(showDays).mockReset();
  });
  afterEach(async () => {
    await endSession();
    stop();
    queryClient.clear();
    resetSession();
    jest.useRealTimers();
  });

  test("Home's answers reach the widget once, and logging out empties it", async () => {
    queryClient.setQueryData(weekKey(SUNDAY), week(day(SUNDAY, OUTFIT)));
    queryClient.setQueryData(weekKey(SUNDAY), week(day(SUNDAY, OUTFIT)));
    expect(shown().map(lines)).toEqual([["White shirt and navy chinos"]]);

    queryClient.setQueryData(
      ["wear-logs", { on: SUNDAY }],
      logs("Black tee", "Blue jeans"),
    );
    expect(lines(shown().at(-1))).toEqual(["Black tee and blue jeans"]);

    await endSession();
    expect(shown().at(-1)).toEqual([]);
  });

  test("another week, as My Week opens, changes nothing", () => {
    queryClient.setQueryData(
      weekKey("2026-12-21"),
      week(day("2026-12-21", OUTFIT)),
    );
    expect(shown()).toEqual([]);
  });

  test("a widget that couldn't be updated is tried again", () => {
    jest.mocked(showDays).mockImplementationOnce(() => {
      throw new Error("no room");
    });
    queryClient.setQueryData(weekKey(SUNDAY), week(day(SUNDAY, OUTFIT)));
    queryClient.setQueryData(weekKey(SUNDAY), week(day(SUNDAY, OUTFIT)));
    expect(shown()).toHaveLength(2);
  });

  test("an app without widgets, such as Expo Go, leaves them alone", () => {
    mockHasWidgets = false;
    queryClient.setQueryData(weekKey(SUNDAY), week(day(SUNDAY, OUTFIT)));
    expect(shown()).toEqual([]);
  });
});
