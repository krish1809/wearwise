import { screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { APP_VERSION } from "../api/config";
import { StartGate } from "../startup/StartGate";
import { fetchConfig, isOlder, waitForApi } from "../startup/startup";
import { renderThemed } from "../test/render";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "x-request-id": "test" },
  });
}

function config(minVersion: string | null, storeUrl: string | null = null) {
  const platform = {
    min_version: minVersion,
    latest_version: null,
    store_url: storeUrl,
  };
  return {
    platforms: { android: platform, ios: platform },
    features: { google: true, stylist: false, email: true },
    message: null,
  };
}

/** A clock that moves only when the wait sleeps. */
function fakeClock() {
  let time = 0;
  const slept: number[] = [];
  return {
    slept,
    now: () => time,
    sleep: async (ms: number) => {
      slept.push(ms);
      time += ms;
    },
  };
}

test("versions compare part by part", () => {
  expect(isOlder("0.1.0", "0.2.0")).toBe(true);
  expect(isOlder("0.10.0", "0.9.0")).toBe(false);
  expect(isOlder("1.0", "1.0.0")).toBe(false);
  expect(isOlder("1.2.3", "1.2.3")).toBe(false);
  expect(isOlder("1.2.3", "1.2.4")).toBe(true);
});

test("the wait for a sleeping server gives up after 90 seconds", async () => {
  const clock = fakeClock();
  const send = jest.fn(async () => {
    throw new TypeError("Network request failed");
  });

  const awake = await waitForApi(send, clock);

  expect(awake).toBe(false);
  const waited = clock.slept.reduce((total, ms) => total + ms, 0);
  expect(waited).toBeLessThanOrEqual(90_000);
  expect(waited).toBeGreaterThan(80_000);
  expect(Math.max(...clock.slept)).toBe(10_000);
});

test("the wait ends when the API answers, not Render's waking page", async () => {
  const clock = fakeClock();
  const answers = [
    new Response("waking", { status: 429 }),
    new Response("waking", { status: 429 }),
    json(200, { status: "ok" }),
  ];
  const send = jest.fn(async () => answers.shift()!);

  expect(await waitForApi(send, clock)).toBe(true);
  expect(send).toHaveBeenCalledTimes(3);
});

test("below the minimum version, the app shows only Update WearWise", async () => {
  const send = jest.fn(async () =>
    json(200, config("99.0.0", "https://example.test/store")),
  );
  await renderThemed(
    <StartGate send={send}>
      <Text>The app</Text>
    </StartGate>,
  );

  expect(
    await screen.findByRole("header", { name: "Update WearWise" }),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole("button", { name: "Update WearWise" }),
  ).toBeOnTheScreen();
  expect(screen.queryByText("The app")).not.toBeOnTheScreen();
});

test("without a store link, the update screen says where to get it and has no button", async () => {
  const send = jest.fn(async () => json(200, config("99.0.0")));
  await renderThemed(
    <StartGate send={send}>
      <Text>The app</Text>
    </StartGate>,
  );

  expect(
    await screen.findByText(/the place you installed WearWise from/),
  ).toBeOnTheScreen();
  expect(screen.queryByRole("button")).not.toBeOnTheScreen();
});

test("the minimum version itself opens the app", async () => {
  const send = jest.fn(async () => json(200, config(APP_VERSION)));
  await renderThemed(
    <StartGate send={send}>
      <Text>The app</Text>
    </StartGate>,
  );

  expect(await screen.findByText("The app")).toBeOnTheScreen();
});

test("when the API stays asleep, the app says it couldn't reach WearWise", async () => {
  const clock = fakeClock();
  const send = jest.fn(async () => new Response("waking", { status: 429 }));
  await renderThemed(
    <StartGate send={send} waitOptions={clock}>
      <Text>The app</Text>
    </StartGate>,
  );

  expect(await screen.findByText("Couldn't reach WearWise")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Try again" })).toBeOnTheScreen();
  expect(screen.queryByText("The app")).not.toBeOnTheScreen();
});

/** A network that never answers, until the request is given up. */
const hanging = jest.fn(
  (request: Request) =>
    new Promise<Response>((_, reject) =>
      request.signal.addEventListener("abort", () =>
        reject(new Error("Aborted")),
      ),
    ),
);

test("a check that never answers is given up at the deadline", async () => {
  const started = Date.now();
  expect(await waitForApi(hanging, { limitMs: 50 })).toBe(false);
  expect(Date.now() - started).toBeLessThan(2_000);
});

test("reading the app's settings is given up after 15 seconds", async () => {
  jest.useFakeTimers();
  try {
    const result = fetchConfig(hanging);
    jest.advanceTimersByTime(15_000);
    expect(await result).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});

test("a stopped wait ends without checking again", async () => {
  const controller = new AbortController();
  controller.abort();
  const send = jest.fn(async () => json(200, {}));
  expect(await waitForApi(send, { signal: controller.signal })).toBe(false);
  expect(send).not.toHaveBeenCalled();
});
