import { QueryClientProvider } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { Slot } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";
import { Linking, Text } from "react-native";

import { queryClient } from "../api/query";
import { endSession, resetSession, startSession } from "../auth/session";
import { weekKey } from "../home/today";
import { setReminders, startReminders } from "../reminders/phone";
import {
  outfitReminders,
  pageFor,
  planReminders,
  waitReminders,
} from "../reminders/reminders";
import { changeReminder, reminderSettings } from "../reminders/settings";
import { useReminders } from "../reminders/useReminders";
import { Reminders } from "../settings/Reminders";
import { useOpenWaiting } from "../share/opening";
import { WAITING } from "../shopping/WaitPicker";
import { candidate } from "../test/shoppingData";
import { json, network } from "../test/network";
import { ThemeProvider } from "../theme";

type Week = Parameters<typeof outfitReminders>[0];
type Logs = NonNullable<Parameters<typeof outfitReminders>[1]>;

const OUTFIT = [
  { slot: "top", core: true, item: { display_name: "White shirt" } },
  { slot: "bottom", core: true, item: { display_name: "Navy chinos" } },
];
const day = (iso: string, pieces: unknown[] = OUTFIT, worn = false) => ({
  day: iso,
  pieces,
  worn,
});
const week = (...days: unknown[]) =>
  ({ start: "2026-12-27", days }) as unknown as Week;
const logs = (...of: unknown[]) => ({ logs: of }) as unknown as Logs;

// Sunday, 7 am on this phone.
const NOW = new Date(2026, 11, 27, 7);
const morning = (date: number, hour = 8) => ({
  at: new Date(2026, 11, date, hour).getTime(),
});

describe("what to remind of", () => {
  test("each planned day's outfit, on its morning", () => {
    expect(
      outfitReminders(
        week(day("2026-12-27"), day("2026-12-28", []), day("2026-12-29")),
        logs(),
        "08:00",
        NOW,
      ),
    ).toEqual([
      {
        id: "outfit:2026-12-27",
        title: "Today's outfit",
        body: "White shirt and navy chinos",
        when: morning(27),
      },
      expect.objectContaining({ id: "outfit:2026-12-29", when: morning(29) }),
    ]);
  });

  test("not a day already worn, nor a time that has passed", () => {
    const days = week(day("2026-12-27"), day("2026-12-28", OUTFIT, true));
    // Something else was logged as worn today.
    expect(outfitReminders(days, logs({}), "08:00", NOW)).toEqual([]);
    expect(outfitReminders(days, logs(), "06:30", NOW)).toEqual([]);
  });

  test("what's slept on, on the day it was chosen for, while it's wanted", () => {
    const list = [
      candidate({ id: "later", remind_on: "2027-01-10" }),
      candidate({ id: "soon", remind_on: "2026-12-30", status: "buy_next" }),
      candidate({ id: "past", remind_on: "2026-12-26" }),
      candidate({ id: "no-day" }),
      candidate({ id: "gone", remind_on: "2026-12-30", status: "skipped" }),
    ];
    const found = waitReminders(list, WAITING, "18:00", NOW);
    expect(found.map(({ id }) => id)).toEqual(["wait:soon", "wait:later"]);
    expect(found[0]).toMatchObject({
      title: "Still want it?",
      body: "Navy chinos: you wanted to think it over until today.",
      when: morning(30, 18),
    });
  });

  test("planning the week, every Sunday", () => {
    expect(planReminders("18:30")[0].when).toEqual({
      weekday: 1,
      hour: 18,
      minute: 30,
    });
  });

  test("each opens its page, and nothing else does", () => {
    expect(pageFor("outfit:2026-12-27")).toBe("/");
    expect(pageFor("plan:sunday")).toBe("/week");
    expect(pageFor("wait:c1")).toEqual({
      pathname: "/shopping/[id]",
      params: { id: "c1" },
    });
    expect(pageFor("something-else")).toBeNull();
  });
});

describe("on the phone", () => {
  const CANDIDATES = "GET /api/v1/candidates";
  const waiting = async () =>
    (await Notifications.getAllScheduledNotificationsAsync()).map(
      ({ identifier }) => identifier,
    );
  const toggle = (name: string) =>
    screen.getByRole("switch", { name: `${name} reminder` });

  function Page() {
    useReminders();
    useOpenWaiting();
    return <Reminders />;
  }
  async function open() {
    await renderRouter({
      _layout: () => (
        <ThemeProvider initialPreference="light">
          <QueryClientProvider client={queryClient}>
            <Page />
            <Slot />
          </QueryClientProvider>
        </ThemeProvider>
      ),
      index: () => <Text>Home</Text>,
      week: () => <Text>My Week</Text>,
    });
  }
  function api(list = [candidate({ remind_on: "2026-12-30" })]) {
    return network({
      "GET /api/v1/plan": () => json(200, week(day("2026-12-27"))),
      "GET /api/v1/wear-logs": () => json(200, logs()),
      [CANDIDATES]: () =>
        json(200, { candidates: list, needs_occasions: false }),
    });
  }

  const defaults = queryClient.getDefaultOptions();
  let stop: () => void;

  beforeEach(async () => {
    // Its clean-up timers would keep Jest from finishing.
    queryClient.setDefaultOptions({
      queries: { ...defaults.queries, retry: false, gcTime: Infinity },
    });
    // Only the date stands still.
    jest.useFakeTimers({
      now: NOW,
      doNotFake: [
        "nextTick",
        "setImmediate",
        "clearImmediate",
        "setTimeout",
        "clearTimeout",
        "setInterval",
        "clearInterval",
        "queueMicrotask",
        "requestAnimationFrame",
        "cancelAnimationFrame",
        "performance",
      ],
    });
    jest.clearAllMocks();
    jest
      .mocked(Notifications.useLastNotificationResponse)
      .mockReturnValue(null);
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValue({ granted: true } as never);
    await startSession({ access_token: "a", refresh_token: "r" });
    stop = startReminders();
  });
  afterEach(async () => {
    await act(async () => endSession());
    // Its removals are done, so the next test starts with none waiting.
    await setReminders("plan", []);
    stop();
    queryClient.clear();
    queryClient.setDefaultOptions(defaults);
    resetSession();
    jest.useRealTimers();
  });

  test("nothing is on, asked for or waiting until it's turned on", async () => {
    const { bodies } = api();
    await open();
    for (const name of ["Today's outfit", "Still want it?", "Plan your week"])
      expect(toggle(name).props.value).toBe(false);
    expect(await waiting()).toEqual([]);
    expect(bodies(CANDIDATES)).toHaveLength(0);
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  test("turned on it waits, at another time it moves, turned off it goes", async () => {
    api();
    await open();
    await fireEvent(toggle("Today's outfit"), "valueChange", true);
    await waitFor(async () =>
      expect(await waiting()).toEqual(["outfit:2026-12-27"]),
    );

    await fireEvent.press(
      screen.getByRole("button", { name: "Time for Today's outfit: 8:00 am" }),
    );
    await fireEvent.press(
      await screen.findByRole("radio", { name: "9:30 am" }),
    );
    await waitFor(() =>
      expect(Notifications.scheduleNotificationAsync).toHaveBeenLastCalledWith(
        expect.objectContaining({
          trigger: expect.objectContaining({
            date: new Date(2026, 11, 27, 9, 30).getTime(),
          }),
        }),
      ),
    );

    await fireEvent(toggle("Plan your week"), "valueChange", true);
    await fireEvent(toggle("Today's outfit"), "valueChange", false);
    await waitFor(async () => expect(await waiting()).toEqual(["plan:sunday"]));
  });

  test("a changed plan or list changes what's waiting", async () => {
    api();
    changeReminder("outfit", { on: true });
    changeReminder("wait", { on: true });
    await open();
    await waitFor(async () =>
      expect((await waiting()).sort()).toEqual([
        "outfit:2026-12-27",
        "wait:c1",
      ]),
    );

    await act(async () => {
      queryClient.setQueryData(
        weekKey("2026-12-27"),
        week(day("2026-12-27", OUTFIT, true), day("2026-12-28")),
      );
      queryClient.setQueryData(["candidates"], {
        candidates: [],
        needs_occasions: false,
      });
    });
    await waitFor(async () =>
      expect(await waiting()).toEqual(["outfit:2026-12-28"]),
    );
  });

  test("when the phone says no, the card says so and leads to its settings", async () => {
    api();
    const settings = jest.spyOn(Linking, "openSettings").mockResolvedValue();
    jest
      .mocked(Notifications.getPermissionsAsync)
      .mockResolvedValue({ granted: false } as never);
    jest
      .mocked(Notifications.requestPermissionsAsync)
      .mockResolvedValueOnce({ granted: false } as never);
    await open();
    await fireEvent(toggle("Plan your week"), "valueChange", true);
    await fireEvent.press(
      await screen.findByRole("button", { name: "Open the phone's settings" }),
    );
    expect(settings).toHaveBeenCalled();
  });

  test("logging out turns them off and removes them", async () => {
    api();
    changeReminder("plan", { on: true, time: "09:00" });
    await open();
    await waitFor(async () => expect(await waiting()).toEqual(["plan:sunday"]));

    await act(async () => endSession());
    await waitFor(async () => expect(await waiting()).toEqual([]));
    expect(reminderSettings().plan).toEqual({ on: false, time: "18:00" });
    expect(Notifications.dismissAllNotificationsAsync).toHaveBeenCalled();
    // Without waiting for the tabs, which are closing.
    expect(
      Notifications.cancelAllScheduledNotificationsAsync,
    ).toHaveBeenCalled();
  });

  test("tapping one opens its page, once", async () => {
    api();
    jest.mocked(Notifications.useLastNotificationResponse).mockReturnValue({
      notification: { request: { identifier: "plan:sunday" } },
    } as never);
    await open();
    await waitFor(() => expect(screen).toHavePathname("/week"));
    expect(Notifications.clearLastNotificationResponse).toHaveBeenCalledTimes(
      1,
    );
  });
});
