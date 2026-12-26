import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";

import LaundryPage from "../../app/laundry";
import { resetSession, startSession } from "../auth/session";
import { Button, toast } from "../components";
import { useWeek } from "../home/today";
import { todayIso } from "../lib/dates";
import { json, network } from "../test/network";
import { REFERENCE } from "../test/profileData";
import { renderThemed } from "../test/render";
import { useUpdateItem } from "../wardrobe/wardrobe";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock("expo-router", () => ({
  useRouter: () => ({ ...mockRouter, canGoBack: () => true }),
}));

const LIST = "GET /api/v1/laundry";
const DONE = "POST /api/v1/laundry/done";
const PLAN = "GET /api/v1/plan";

function row(id: string, display_name: string, in_laundry = false) {
  return {
    item: {
      id,
      display_name,
      category_id: id,
      slot: "top",
      color_primary: "navy",
      color_hex: null,
      status: in_laundry ? "laundry" : "available",
      archived: false,
      photo: null,
    },
    in_laundry,
    wears_since_wash: 2,
    wears_before_wash: 2,
  };
}

const TEE = row("i1", "White tee", true);
const SHIRT = row("i2", "Blue shirt");

function api(overrides: Parameters<typeof network>[0] = {}) {
  return network({
    "GET /api/v1/reference": () => json(200, REFERENCE),
    [LIST]: () => json(200, { items: [TEE, SHIRT] }),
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

beforeEach(() => {
  resetSession();
  jest.clearAllMocks();
});
afterEach(() => jest.restoreAllMocks());

test("lists what's in the wash and what's due one, and opens an item", async () => {
  api();
  await renderSignedIn(<LaundryPage />);

  expect(
    await screen.findByRole("checkbox", { name: "White tee, In the laundry" }),
  ).not.toBeChecked();
  expect(
    screen.getByRole("checkbox", {
      name: "Blue shirt, Worn 2 of 2 times since its last wash",
    }),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Open White tee" }));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: "/item/[id]",
    params: { id: "i1" },
  });
});

test("washes only what's ticked, and the plan hears about it", async () => {
  const said = jest.spyOn(toast, "success");
  const { bodies, sent } = api({
    [DONE]: () => json(200, { items: [TEE] }),
  });
  await renderSignedIn(
    <>
      <Behind />
      <LaundryPage />
    </>,
  );
  const plans = () => sent.filter((s) => s.route === PLAN).length;

  await screen.findByRole("checkbox", { name: /^White tee/ });
  expect(
    screen.getByRole("button", { name: "Laundry done for selected" }),
  ).toBeDisabled();
  await fireEvent.press(screen.getByRole("checkbox", { name: /^White tee/ }));
  await fireEvent.press(screen.getByRole("checkbox", { name: /^Blue shirt/ }));
  // Pressing again takes the tick away.
  await fireEvent.press(screen.getByRole("checkbox", { name: /^White tee/ }));
  expect(plans()).toBe(1);
  await fireEvent.press(
    screen.getByRole("button", { name: "Laundry done for 1" }),
  );

  await waitFor(() =>
    expect(said).toHaveBeenCalledWith("1 item is clean again"),
  );
  expect(bodies(DONE)).toEqual([{ item_ids: ["i2"] }]);
  expect(screen.queryByRole("checkbox", { name: /^Blue shirt/ })).toBeNull();
  expect(plans()).toBe(2);
});

test("All clean washes everything", async () => {
  const said = jest.spyOn(toast, "success");
  const { bodies } = api({ [DONE]: () => json(200, { items: [] }) });
  await renderSignedIn(<LaundryPage />);

  await fireEvent.press(
    await screen.findByRole("button", { name: "All clean" }),
  );

  expect(await screen.findByText("Nothing needs washing")).toBeOnTheScreen();
  expect(bodies(DONE)).toEqual([{ item_ids: ["i1", "i2"] }]);
  expect(said).toHaveBeenCalledWith("2 items are clean again");
});

test("when washing fails, it says why and keeps the ticks", async () => {
  const said = jest.spyOn(toast, "error");
  api({ [DONE]: () => json(500, {}) });
  await renderSignedIn(<LaundryPage />);
  await fireEvent.press(
    await screen.findByRole("checkbox", { name: /^White tee/ }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Laundry done for 1" }),
  );

  await waitFor(() => expect(said).toHaveBeenCalledTimes(1));
  expect(screen.getByRole("checkbox", { name: /^White tee/ })).toBeChecked();
});

test("a failed load offers another try", async () => {
  let failed = false;
  api({
    [LIST]: () => {
      if (failed) return json(200, { items: [TEE] });
      failed = true;
      return json(500, {});
    },
  });
  await renderSignedIn(<LaundryPage />);

  expect(
    await screen.findByText("Couldn't load the laundry"),
  ).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  expect(
    await screen.findByRole("checkbox", { name: /^White tee/ }),
  ).toBeOnTheScreen();
});

test("an item washed from its own page leaves the list, and its tick with it", async () => {
  let washed = false;
  const { sent } = api({
    [LIST]: () => json(200, { items: washed ? [SHIRT] : [TEE, SHIRT] }),
    "PATCH /api/v1/items/i1": () => {
      washed = true;
      return json(200, { id: "i1" });
    },
  });
  function ItemPageStandIn() {
    const update = useUpdateItem("i1");
    return (
      <Button
        label="Set available"
        onPress={() => update.mutate({ status: "available" })}
      />
    );
  }
  await renderSignedIn(
    <>
      <Behind />
      <LaundryPage />
      <ItemPageStandIn />
    </>,
  );
  await fireEvent.press(
    await screen.findByRole("checkbox", { name: /^White tee/ }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Set available" }));

  await waitFor(() =>
    expect(screen.queryByRole("checkbox", { name: /^White tee/ })).toBeNull(),
  );
  expect(
    screen.getByRole("button", { name: "Laundry done for selected" }),
  ).toBeDisabled();
  await waitFor(() =>
    expect(sent.filter((s) => s.route === PLAN)).toHaveLength(2),
  );
});

test("a tick made while a wash is being saved is kept", async () => {
  let answerPlan = () => undefined as void;
  const planned = new Promise<void>((resolve) => (answerPlan = resolve));
  let washed = false;
  api({
    [DONE]: () => {
      washed = true;
      return json(200, { items: [SHIRT] });
    },
    [PLAN]: async () => {
      if (washed) await planned;
      return json(200, { start: todayIso(), days: [] });
    },
  });
  await renderSignedIn(
    <>
      <Behind />
      <LaundryPage />
    </>,
  );
  await fireEvent.press(
    await screen.findByRole("checkbox", { name: /^White tee/ }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Laundry done for 1" }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("checkbox", { name: /^White tee/ })).toBeNull(),
  );

  // The plan hasn't answered yet.
  await fireEvent.press(screen.getByRole("checkbox", { name: /^Blue shirt/ }));
  await act(async () => answerPlan());

  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Laundry done for 1" }),
    ).toBeEnabled(),
  );
  expect(screen.getByRole("checkbox", { name: /^Blue shirt/ })).toBeChecked();
});

test("an item that's still due a wash isn't called clean", async () => {
  const clean = jest.spyOn(toast, "success");
  const said = jest.spyOn(toast, "error");
  api({ [DONE]: () => json(200, { items: [SHIRT] }) });
  await renderSignedIn(<LaundryPage />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "All clean" }),
  );

  await waitFor(() =>
    expect(said).toHaveBeenCalledWith(
      expect.stringMatching(/^Still due a wash: Blue shirt\./),
    ),
  );
  expect(clean).toHaveBeenCalledWith("1 item is clean again");
});
