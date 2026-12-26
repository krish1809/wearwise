import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import { Storage } from "expo-sqlite/kv-store";
import type { ReactNode } from "react";
import { Text } from "react-native";

import { forgetOnSignOut, queryClient } from "../api/query";
import { AuthProvider, useAuth } from "../auth/AuthProvider";
import { refreshStore } from "../auth/refreshStore";
import { endSession, resetSession, startSession } from "../auth/session";
import { useWeek } from "../home/today";
import { noteLost, noteReached } from "../offline/connection";
import { WithOfflineBanner } from "../offline/OfflineBanner";
import {
  forgetSaved,
  isSavedCopy,
  rememberConfig,
  rememberUser,
  restartSaved,
  restoreSaved,
  startSaving,
} from "../offline/saved";
import { StartGate } from "../startup/StartGate";
import type { AppConfig } from "../startup/startup";
import { json, network } from "../test/network";
import { ThemeProvider } from "../theme";
import {
  itemQueryKey,
  itemsQueryKey,
  NO_FILTERS,
  useItems,
} from "../wardrobe/wardrobe";

const SAM = {
  id: "u1",
  email: "sam@example.com",
  name: "Sam Lee",
  onboarding_completed: true,
  is_demo: false,
  created_at: "2026-12-19T10:00:00Z",
  demo_ends_at: null,
};

function config(minVersion: string | null = null): AppConfig {
  const platform = {
    min_version: minVersion,
    latest_version: null,
    store_url: null,
  };
  return {
    platforms: { android: platform, ios: platform },
    features: { google: true, stylist: false, email: true },
    message: null,
  };
}

const wardrobeKey = [...itemsQueryKey, NO_FILTERS];
const wardrobe = (name: string) => ({
  pages: [{ items: [{ id: "i1", display_name: name }], next_cursor: null }],
  pageParams: [undefined],
});
const page = (name: string) =>
  json(200, { items: [{ id: "i1", display_name: name }], next_cursor: null });

const down = () => {
  throw new TypeError("Network request failed");
};
const CONFIG = "GET /api/v1/app/config";
const HEALTH = "GET /api/v1/health";
const ME = "GET /api/v1/auth/me";
const ITEMS = "GET /api/v1/items";
const REFRESH = "POST /api/v1/auth/app/refresh";
const OFFLINE = /Can't reach WearWise\. You're seeing/;

let stopSaving: () => void;

/** A phone where Sam signed in and saw their wardrobe, then closed the app. */
async function usedBefore() {
  await refreshStore.set("refresh-1");
  rememberConfig(config());
  rememberUser(SAM);
  queryClient.setQueryData(wardrobeKey, wardrobe("Blue shirt"));
  closeApp();
}

function closeApp() {
  restartSaved();
  queryClient.clear();
}

/** Lets the app's own waits pass only when the test says so. */
function heldSleep() {
  const waiting: (() => void)[] = [];
  return {
    options: {
      sleep: () => new Promise<void>((resolve) => waiting.push(resolve)),
    },
    pass: () => act(async () => waiting.splice(0).forEach((wake) => wake())),
  };
}

function Wardrobe() {
  const { state, logOut } = useAuth();
  if (state.status !== "signed-in") return <Text>{state.status}</Text>;
  return <Items name={state.user.name ?? ""} onLogOut={() => void logOut()} />;
}

function Items({ name, onLogOut }: { name: string; onLogOut: () => void }) {
  const items = useItems(NO_FILTERS);
  return (
    <>
      <Text onPress={onLogOut}>{name}</Text>
      <Text>{items.data?.pages[0].items[0].display_name ?? "nothing"}</Text>
    </>
  );
}

// As the sign-in gate puts it over the app's screens.
function Banner({ children }: { children: ReactNode }) {
  const { state, unconfirmed } = useAuth();
  return (
    <WithOfflineBanner
      signedIn={state.status === "signed-in"}
      unconfirmed={unconfirmed}
    >
      {children}
    </WithOfflineBanner>
  );
}

function openApp(options?: Parameters<typeof StartGate>[0]["waitOptions"]) {
  return render(
    <ThemeProvider initialPreference="light">
      <StartGate waitOptions={options}>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <Banner>
              <Wardrobe />
            </Banner>
          </AuthProvider>
        </QueryClientProvider>
      </StartGate>
    </ThemeProvider>,
  );
}

beforeEach(async () => {
  resetSession();
  await refreshStore.clear();
  forgetSaved();
  closeApp();
  noteReached();
  forgetOnSignOut();
  stopSaving = startSaving();
});

afterEach(() => {
  stopSaving();
  closeApp();
  jest.useRealTimers();
});

test("without a connection the app opens on what was saved, and catches up when it's back", async () => {
  await usedBefore();
  const sleep = heldSleep();
  const answers = {
    [CONFIG]: down as () => Response,
    [HEALTH]: down as () => Response,
    [ME]: down as () => Response,
    [ITEMS]: down as () => Response,
  };
  network(answers);
  await openApp(sleep.options);

  expect(await screen.findByText("Blue shirt")).toBeOnTheScreen();
  expect(screen.getByText("Sam Lee")).toBeOnTheScreen();
  expect(screen.getByText(OFFLINE)).toBeOnTheScreen();

  answers[CONFIG] = () => json(200, config());
  answers[HEALTH] = () => json(200, { status: "ok" });
  answers[ME] = () => json(200, { ...SAM, name: "Samira Lee" });
  answers[ITEMS] = () => page("Navy shirt");
  await sleep.pass();

  expect(await screen.findByText("Navy shirt")).toBeOnTheScreen();
  expect(await screen.findByText("Samira Lee")).toBeOnTheScreen();
  await waitFor(() => expect(screen.queryByText(OFFLINE)).toBeNull());
});

test("while the server wakes up, the app opens on what was saved after four seconds", async () => {
  await usedBefore();
  jest.useFakeTimers();
  network({
    [CONFIG]: () => new Promise<Response>(() => {}),
    [HEALTH]: () => new Promise<Response>(() => {}),
    [ME]: () => new Promise<Response>(() => {}),
    [ITEMS]: () => new Promise<Response>(() => {}),
  });
  await openApp();

  await act(() => jest.advanceTimersByTimeAsync(3_900));
  expect(screen.queryByText("Blue shirt")).toBeNull();
  await act(() => jest.advanceTimersByTimeAsync(200));

  expect(screen.getByText("Blue shirt")).toBeOnTheScreen();
  expect(screen.queryByText("Waking WearWise up")).toBeNull();
});

test("a connection lost just after the start opens the saved copy too", async () => {
  await usedBefore();
  network({
    [CONFIG]: () => json(200, config()),
    [HEALTH]: down,
    [ME]: down,
    [ITEMS]: down,
  });
  await openApp(heldSleep().options);

  expect(await screen.findByText("Blue shirt")).toBeOnTheScreen();
});

test("a fault on the server isn't a lost connection: it offers another try", async () => {
  await usedBefore();
  network({
    [CONFIG]: () => json(200, config()),
    [ME]: () => json(500, {}),
  });
  await openApp(heldSleep().options);

  expect(await screen.findByText("unreachable")).toBeOnTheScreen();
  expect(screen.queryByText("Blue shirt")).toBeNull();
});

test("a fault while renewing the sign-in offers another try, not old data", async () => {
  await usedBefore();
  network({
    [CONFIG]: () => json(200, config()),
    [ME]: () => json(401, { error: { code: "not_authenticated" } }),
    [REFRESH]: () => json(500, {}),
  });
  await openApp(heldSleep().options);

  expect(await screen.findByText("unreachable")).toBeOnTheScreen();
  expect(screen.queryByText("Blue shirt")).toBeNull();
});

test("a server that answers with faults at first is asked again until it's right", async () => {
  await usedBefore();
  jest.useFakeTimers();
  const answers: Record<string, () => Response> = {
    [CONFIG]: down,
    [HEALTH]: down,
    [ME]: down,
    [ITEMS]: down,
  };
  const { bodies } = network(answers);
  await openApp();
  await act(() => jest.advanceTimersByTimeAsync(100));
  expect(screen.getByText("Blue shirt")).toBeOnTheScreen();

  // Up, but without its database: the health check says 503, and nothing else is asked yet.
  answers[HEALTH] = () => json(503, { status: "down" });
  const asked = bodies(ME).length;
  await act(() => jest.advanceTimersByTimeAsync(20_000));
  expect(bodies(ME)).toHaveLength(asked);
  expect(screen.getByText(OFFLINE)).toBeOnTheScreen();

  // Healthy, but everything else still fails.
  answers[HEALTH] = () => json(200, { status: "ok" });
  answers[CONFIG] = answers[ME] = answers[ITEMS] = () => json(500, {});
  await act(() => jest.advanceTimersByTimeAsync(40_000));
  expect(screen.getByText("Blue shirt")).toBeOnTheScreen();
  expect(screen.getByText(OFFLINE)).toBeOnTheScreen();

  answers[ME] = () => json(200, SAM);
  answers[ITEMS] = () => page("Navy shirt");
  await act(() => jest.advanceTimersByTimeAsync(31_000));
  expect(screen.getByText("Navy shirt")).toBeOnTheScreen();
  expect(screen.queryByText(OFFLINE)).toBeNull();

  answers[CONFIG] = () => json(200, config("99.0.0"));
  await act(() => jest.advanceTimersByTimeAsync(31_000));
  expect(screen.getByText("Update WearWise")).toBeOnTheScreen();
});

test("an answer after the app opened on the saved copy still counts", async () => {
  await usedBefore();
  jest.useFakeTimers();
  let answer: (response: Response) => void = () => {};
  const never = () => new Promise<Response>(() => {});
  network({
    [CONFIG]: () => new Promise<Response>((resolve) => (answer = resolve)),
    [HEALTH]: never,
    [ME]: never,
    [ITEMS]: never,
  });
  await openApp();
  await act(() => jest.advanceTimersByTimeAsync(4_100));
  expect(screen.getByText("Blue shirt")).toBeOnTheScreen();

  await act(async () => answer(json(200, config("99.0.0"))));

  expect(screen.getByText("Update WearWise")).toBeOnTheScreen();
});

test("forms can tell the saved copy from the API's answer", async () => {
  await usedBefore();
  restoreSaved();
  const state = () => queryClient.getQueryState(wardrobeKey)!;
  expect(isSavedCopy(state())).toBe(true);

  await new Promise((resolve) => setTimeout(resolve, 5));
  queryClient.setQueryData(wardrobeKey, wardrobe("Navy shirt"));
  restoreSaved();

  expect(isSavedCopy(state())).toBe(false);
});

test("the app saves and forgets by itself, without a test setting it up", async () => {
  await jest.isolateModulesAsync(async () => {
    const saved =
      jest.requireActual<typeof import("../offline/saved")>("../offline/saved");
    const query =
      jest.requireActual<typeof import("../api/query")>("../api/query");
    const session =
      jest.requireActual<typeof import("../auth/session")>("../auth/session");
    const { Storage: phone } = jest.requireMock<
      typeof import("expo-sqlite/kv-store")
    >("expo-sqlite/kv-store");
    saved.rememberUser(SAM);
    query.queryClient.setQueryData(wardrobeKey, wardrobe("Blue shirt"));
    saved.restartSaved();
    expect(phone.getItemSync("saved")).toContain("Blue shirt");

    await session.endSession();

    expect(phone.getItemSync("saved")).toBeNull();
    query.queryClient.clear();
  });
});

test("a version found too old after an offline start still has to update", async () => {
  await usedBefore();
  const sleep = heldSleep();
  const answers = {
    [CONFIG]: down as () => Response,
    [HEALTH]: down as () => Response,
    [ME]: down as () => Response,
    [ITEMS]: down as () => Response,
  };
  network(answers);
  await openApp(sleep.options);
  expect(await screen.findByText("Blue shirt")).toBeOnTheScreen();

  answers[CONFIG] = () => json(200, config("99.0.0"));
  answers[HEALTH] = () => json(200, { status: "ok" });
  await sleep.pass();

  expect(
    await screen.findByRole("header", { name: "Update WearWise" }),
  ).toBeOnTheScreen();
  expect(screen.queryByText("Blue shirt")).toBeNull();
});

test("a sign-in that ended elsewhere closes the saved copy once WearWise answers", async () => {
  await usedBefore();
  const sleep = heldSleep();
  const answers = {
    [CONFIG]: down as () => Response,
    [HEALTH]: down as () => Response,
    [ME]: down as () => Response,
    [ITEMS]: down as () => Response,
    [REFRESH]: down as () => Response,
  };
  network(answers);
  await openApp(sleep.options);
  expect(await screen.findByText("Blue shirt")).toBeOnTheScreen();

  const refused = (code: string) => () =>
    json(401, { error: { code, message: "Log in", fields: null } });
  answers[CONFIG] = () => json(200, config());
  answers[HEALTH] = () => json(200, { status: "ok" });
  answers[ME] = refused("not_authenticated");
  answers[ITEMS] = refused("not_authenticated");
  answers[REFRESH] = refused("refresh_failed");
  await sleep.pass();

  expect(await screen.findByText("signed-out")).toBeOnTheScreen();
  expect(Storage.getItemSync("saved")).toBeNull();
});

test("logging out deletes the saved copy, and nothing saves it again", async () => {
  await usedBefore();
  await startSession({ access_token: "a", refresh_token: "refresh-1" });
  expect(Storage.getItemSync("saved")).toContain("Blue shirt");
  restoreSaved();

  await endSession();
  // An answer that was on its way when they logged out.
  queryClient.setQueryData(wardrobeKey, wardrobe("Late shirt"));
  restartSaved();

  expect(Storage.getItemSync("saved")).toBeNull();
  expect(restoreSaved()).toBeNull();
});

test("signed out, a saved copy left behind is never opened", async () => {
  await usedBefore();
  await refreshStore.clear();
  const sleep = heldSleep();
  network({ [CONFIG]: down, [HEALTH]: down });
  await openApp(sleep.options);

  expect(await screen.findByText("Waking WearWise up")).toBeOnTheScreen();
  expect(screen.queryByText("Blue shirt")).toBeNull();
});

test("the next person on this phone starts with an empty copy", async () => {
  await usedBefore();

  rememberUser({ ...SAM, id: "u2", name: "Alex" });
  restartSaved();

  expect(Storage.getItemSync("saved")).not.toContain("Blue shirt");
  expect(Storage.getItemSync("saved")).toContain("Alex");
});

test("a copy saved by another version of the app isn't used", async () => {
  await usedBefore();
  const old = JSON.parse(Storage.getItemSync("saved")!);
  Storage.setItemSync("saved", JSON.stringify({ ...old, version: "0.0.1" }));

  expect(restoreSaved()).toBeNull();
});

test("searches aren't saved, and only the newest fifty items' pages are", async () => {
  rememberConfig(config());
  rememberUser(SAM);
  queryClient.setQueryData(
    [...itemsQueryKey, { ...NO_FILTERS, q: "red" }],
    wardrobe("Red scarf"),
  );
  for (let n = 1; n <= 51; n++)
    queryClient.setQueryData(
      itemQueryKey(`i${n}`),
      { id: `i${n}` },
      { updatedAt: n },
    );
  closeApp();

  const { queries } = JSON.parse(Storage.getItemSync("saved")!);
  const kept = Object.values(queries as Record<string, { key: string[] }>);
  expect(kept).toHaveLength(50);
  expect(kept.some(({ key }) => key[1] === "i1")).toBe(false);
  expect(Storage.getItemSync("saved")).not.toContain("Red scarf");
});

test("the latest saved week still shows today when there's no connection", async () => {
  const week = (start: string, days: string[]) =>
    queryClient.setQueryData(["plan", start], {
      start,
      days: days.map((iso) => ({ day: iso, pieces: [] })),
      laundry_weekday: null,
      engine_version: "1",
    });
  week("2026-12-25", ["2026-12-25", "2026-12-26", "2026-12-27"]);
  week("2026-12-26", ["2026-12-26", "2026-12-27", "2026-12-28"]);
  network({ "GET /api/v1/plan": down });
  function Week() {
    const { data } = useWeek("2026-12-27");
    return <Text>{data?.days.map((d) => d.day).join(" ") ?? "nothing"}</Text>;
  }
  const page = (
    <QueryClientProvider client={queryClient}>
      <Week />
    </QueryClientProvider>
  );

  noteLost();
  await render(page);

  expect(await screen.findByText("2026-12-27 2026-12-28")).toBeOnTheScreen();
});

test("one lost request doesn't bring the banner up", async () => {
  jest.useFakeTimers();
  await render(
    <ThemeProvider initialPreference="light">
      <WithOfflineBanner signedIn unconfirmed={false}>
        <Text>The app</Text>
      </WithOfflineBanner>
    </ThemeProvider>,
  );

  await act(async () => noteLost());
  await act(() => jest.advanceTimersByTimeAsync(3_000));
  expect(screen.queryByText(OFFLINE)).toBeNull();
  await act(() => jest.advanceTimersByTimeAsync(1_100));
  expect(screen.getByText(OFFLINE)).toBeOnTheScreen();
  await act(async () => noteReached());
  await act(() => jest.advanceTimersByTimeAsync(10));
  expect(screen.queryByText(OFFLINE)).toBeNull();
});
