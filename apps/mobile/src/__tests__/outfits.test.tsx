import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Alert as NativeAlert } from "react-native";

import Outfits from "../../app/(tabs)/outfits";
import OutfitPage from "../../app/outfit/[id]";
import { resetSession, startSession } from "../auth/session";
import { Button, toast } from "../components";
import { todayIso } from "../lib/dates";
import type { Outfit } from "../outfits/outfits";
import { json, network } from "../test/network";
import { REFERENCE } from "../test/profileData";
import { renderThemed } from "../test/render";
import { useDeleteItem, useUpdateItem } from "../wardrobe/wardrobe";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockFocused = true;
jest.mock("expo-router", () => ({
  useRouter: () => ({ ...mockRouter, canGoBack: () => true }),
  useLocalSearchParams: () => ({ id: "o1" }),
  useNavigation: () => ({ isFocused: () => mockFocused }),
}));

function piece(slot: string, name: string, removed = false) {
  return {
    slot,
    name,
    removed,
    item: removed
      ? null
      : {
          id: slot,
          display_name: name,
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

function outfit(overrides: Partial<Outfit> = {}): Outfit {
  return {
    id: "o1",
    name: null,
    display_name: "White shirt and navy chinos",
    template_id: "separates",
    occasion_id: "college",
    is_favorite: false,
    complete: true,
    pieces: [piece("top", "White shirt"), piece("bottom", "Navy chinos")],
    wear_count: 0,
    last_worn_on: null,
    source: "engine",
    engine_version: "1.0",
    score: 0.8,
    reasons: [{ code: "a", kind: "positive", text: "Clear contrast." }],
    created_at: "2026-12-20T10:00:00Z",
    updated_at: "2026-12-20T10:00:00Z",
    ...overrides,
  };
}

const ONE = "/api/v1/outfits/o1";
const WEAR = "POST /api/v1/wear-logs";

function api(overrides: Parameters<typeof network>[0] = {}) {
  return network({
    "GET /api/v1/reference": () => json(200, REFERENCE),
    "GET /api/v1/outfits": () =>
      json(200, { outfits: [outfit()], next_cursor: null }),
    [`GET ${ONE}`]: () => json(200, outfit()),
    "GET /api/v1/wear-logs": () => json(200, { logs: [], next_cursor: null }),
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

/** The query of each request to the outfits list, in order. */
const listQueries = (fetch: jest.Mock) =>
  fetch.mock.calls
    .map(([request]) => (request as Request).url)
    .filter((url) => /\/api\/v1\/outfits(\?|$)/.test(url))
    .map((url) => new URLSearchParams(url.split("?")[1] ?? ""));

beforeEach(() => {
  resetSession();
  mockFocused = true;
  jest.clearAllMocks();
});

test("lists saved outfits, and each opens its page", async () => {
  api({
    "GET /api/v1/outfits": () =>
      json(200, {
        outfits: [outfit({ is_favorite: true, complete: false })],
        next_cursor: null,
      }),
  });
  await renderSignedIn(<Outfits />);

  await fireEvent.press(
    await screen.findByRole("button", {
      name: "White shirt and navy chinos, favourite, College / everyday · Not worn yet · A piece was deleted",
    }),
  );
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: "/outfit/[id]",
    params: { id: "o1" },
  });
});

test("favourites only asks the API for favourites", async () => {
  const { fetch } = api({
    "GET /api/v1/outfits": () => json(200, { outfits: [], next_cursor: null }),
  });
  await renderSignedIn(<Outfits />);
  expect(await screen.findByText("No outfits yet")).toBeOnTheScreen();

  await fireEvent.press(
    screen.getByRole("togglebutton", { name: "Favourites only" }),
  );
  expect(await screen.findByText("No favourites yet")).toBeOnTheScreen();
  expect(listQueries(fetch).map((query) => query.get("favorite"))).toEqual([
    null,
    "true",
  ]);
});

test("building, remixing, and editing each have a button", async () => {
  api();
  await renderSignedIn(<Outfits />);
  for (const [name, path] of [
    ["New outfit", "/outfit/new"],
    ["Remix", "/remix"],
    ["Suggest outfits", "/suggest"],
  ]) {
    await fireEvent.press(await screen.findByRole("button", { name }));
    expect(mockRouter.push).toHaveBeenLastCalledWith(path);
  }
});

test("an outfit's page opens it for editing", async () => {
  api();
  await renderSignedIn(<OutfitPage />);
  await fireEvent.press(await screen.findByRole("button", { name: "Edit" }));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: "/outfit/edit/[id]",
    params: { id: "o1" },
  });
});

test("reaching the end of the list loads the next page, once", async () => {
  const { fetch } = api({
    "GET /api/v1/outfits": () => {
      const page = listQueries(fetch).length;
      return json(200, {
        outfits: [outfit({ id: `o${page}`, display_name: `Outfit ${page}` })],
        next_cursor: page === 1 ? "next" : null,
      });
    },
  });
  await renderSignedIn(<Outfits />);

  expect(
    await screen.findByRole("button", { name: /^Outfit 2, / }),
  ).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: /^Outfit 1, / })).toBeOnTheScreen();
  expect(listQueries(fetch).map((query) => query.get("cursor"))).toEqual([
    null,
    "next",
  ]);
});

test("a list that can't load offers to try again", async () => {
  let failed = false;
  api({
    "GET /api/v1/outfits": () => {
      if (failed) return json(200, { outfits: [outfit()], next_cursor: null });
      failed = true;
      return json(500, { error: { code: "internal", message: "Down." } });
    },
  });
  await renderSignedIn(<Outfits />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "Try again" }),
  );
  expect(
    await screen.findByRole("button", { name: /^White shirt/ }),
  ).toBeOnTheScreen();
});

test("a failed next page asks once, then waits for the person", async () => {
  let down = true;
  const { fetch } = api({
    "GET /api/v1/outfits": (_body, url) => {
      if (!url.includes("cursor="))
        return json(200, { outfits: [outfit()], next_cursor: "next" });
      return down
        ? json(500, { error: { code: "internal", message: "Down." } })
        : json(200, {
            outfits: [outfit({ id: "o2", display_name: "Outfit 2" })],
            next_cursor: null,
          });
    },
  });
  await renderSignedIn(<Outfits />);
  await screen.findByRole("button", { name: /^White shirt/ });
  const reachEnd = () =>
    act(async () => screen.getByTestId("outfits-list").props.onEndReached());
  const more = () =>
    listQueries(fetch).filter((query) => query.get("cursor")).length;
  await reachEnd();
  expect(
    await screen.findByText("Couldn't load more outfits."),
  ).toBeOnTheScreen();
  await reachEnd();
  await reachEnd();
  expect(more()).toBe(1);

  down = false;
  await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  expect(
    await screen.findByRole("button", { name: /^Outfit 2/ }),
  ).toBeOnTheScreen();
  expect(more()).toBe(2);
});

test("a favourite shows at once, and goes back if saving fails", async () => {
  let answer: (response: Response) => void = () => undefined;
  const { bodies } = api({
    [`PATCH ${ONE}`]: () =>
      new Promise<Response>((resolve) => (answer = resolve)),
  });
  await renderSignedIn(<OutfitPage />);

  // The library's "checked" matchers leave out toggle buttons.
  const star = async (checked: boolean) => {
    const button = await screen.findByRole("togglebutton", {
      name: "Favourite",
    });
    await waitFor(() =>
      expect(button.props.accessibilityState.checked).toBe(checked),
    );
    return button;
  };
  await fireEvent.press(await star(false));
  expect(await star(true)).toBeOnTheScreen();
  expect(bodies(`PATCH ${ONE}`)).toEqual([{ is_favorite: true }]);

  await act(async () =>
    answer(json(500, { error: { code: "internal", message: "Not saved." } })),
  );
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Not saved."));
  expect(await star(false)).toBeOnTheScreen();
});

test("an outfit's page lists when it was worn, and the tab opens the whole log", async () => {
  const { fetch } = api({
    "GET /api/v1/wear-logs": () =>
      json(200, {
        logs: [
          {
            id: "w1",
            worn_on: todayIso(),
            outfit_id: "o1",
            outfit_name: "White shirt and navy chinos",
            occasion_id: null,
            note: "Interview",
            pieces: [piece("top", "White shirt")],
          },
        ],
        next_cursor: null,
      }),
  });
  await renderSignedIn(
    <>
      <OutfitPage />
      <Outfits />
    </>,
  );

  expect(await screen.findByText("Interview")).toBeOnTheScreen();
  expect(
    fetch.mock.calls.some(([request]) =>
      (request as Request).url.includes("/wear-logs?outfit_id=o1"),
    ),
  ).toBe(true);
  await fireEvent.press(
    await screen.findByRole("button", { name: "Wear log" }),
  );
  expect(mockRouter.push).toHaveBeenCalledWith("/worn");
});

test("worn today in one tap; then the page says so", async () => {
  let worn = false;
  const { bodies } = api({
    [`GET ${ONE}`]: () =>
      json(
        200,
        outfit(worn ? { wear_count: 1, last_worn_on: todayIso() } : {}),
      ),
    [WEAR]: () => {
      worn = true;
      return json(201, { id: "w1" });
    },
  });
  await renderSignedIn(<OutfitPage />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "I wore this today" }),
  );

  expect(
    await screen.findByRole("button", { name: "Worn today" }),
  ).toBeDisabled();
  expect(
    screen.getByText("College / everyday · Worn 1 time, last today"),
  ).toBeOnTheScreen();
  expect(bodies(WEAR)).toEqual([{ worn_on: todayIso(), outfit_id: "o1" }]);
});

test("another day must be real and not after today", async () => {
  const { bodies } = api({ [WEAR]: () => json(201, { id: "w1" }) });
  await renderSignedIn(<OutfitPage />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "Another day" }),
  );

  for (const wrong of ["2026-02-30", "2999-01-01", ""]) {
    await fireEvent.changeText(screen.getByLabelText("Day"), wrong);
    await fireEvent.press(screen.getByRole("button", { name: "Mark as worn" }));
    expect(
      screen.getByText("Write a day up to today, as year-month-day."),
    ).toBeOnTheScreen();
  }
  expect(bodies(WEAR)).toHaveLength(0);

  await fireEvent.changeText(screen.getByLabelText("Day"), "2026-10-05");
  await fireEvent.press(screen.getByRole("button", { name: "Mark as worn" }));
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Mark as worn" })).toBeNull(),
  );
  expect(bodies(WEAR)).toEqual([{ worn_on: "2026-10-05", outfit_id: "o1" }]);
});

test("duplicating opens the copy", async () => {
  api({
    [`POST ${ONE}/duplicate`]: () => json(201, outfit({ id: "o2" })),
  });
  await renderSignedIn(<OutfitPage />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "Duplicate" }),
  );
  await waitFor(() =>
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: "/outfit/[id]",
      params: { id: "o2" },
    }),
  );
});

test("an outfit is deleted only after the confirm", async () => {
  const confirm = jest.spyOn(NativeAlert, "alert").mockImplementation();
  const { sent } = api({
    [`DELETE ${ONE}`]: () => new Response(null, { status: 204 }),
  });
  const deletes = () => sent.filter((s) => s.route === `DELETE ${ONE}`).length;
  await renderSignedIn(<OutfitPage />);
  await fireEvent.press(await screen.findByRole("button", { name: "Delete" }));
  expect(confirm.mock.calls[0][0]).toBe("Delete White shirt and navy chinos?");
  expect(deletes()).toBe(0);

  await act(async () => {
    confirm.mock.calls[0][2]
      ?.find((button) => button.text === "Delete outfit")
      ?.onPress?.();
  });
  await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
  expect(deletes()).toBe(1);
  confirm.mockRestore();
});

test("a delete or copy that ends after they left doesn't move them", async () => {
  const confirm = jest.spyOn(NativeAlert, "alert").mockImplementation();
  api({
    [`DELETE ${ONE}`]: () => new Response(null, { status: 204 }),
    [`POST ${ONE}/duplicate`]: () => json(201, outfit({ id: "o2" })),
  });
  await renderSignedIn(<OutfitPage />);
  await screen.findByRole("button", { name: "Duplicate" });
  mockFocused = false;

  await fireEvent.press(screen.getByRole("button", { name: "Duplicate" }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Copy saved"));
  await fireEvent.press(screen.getByRole("button", { name: "Delete" }));
  await act(async () => {
    confirm.mock.calls[0][2]
      ?.find((button) => button.text === "Delete outfit")
      ?.onPress?.();
  });
  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith("Outfit deleted"),
  );
  expect(mockRouter.push).not.toHaveBeenCalled();
  expect(mockRouter.back).not.toHaveBeenCalled();
  confirm.mockRestore();
});

test("a delete that fails says why and stays", async () => {
  const confirm = jest.spyOn(NativeAlert, "alert").mockImplementation();
  api({
    [`DELETE ${ONE}`]: () =>
      json(500, { error: { code: "internal", message: "Not deleted." } }),
  });
  await renderSignedIn(<OutfitPage />);
  await fireEvent.press(await screen.findByRole("button", { name: "Delete" }));
  await act(async () => {
    confirm.mock.calls[0][2]
      ?.find((button) => button.text === "Delete outfit")
      ?.onPress?.();
  });
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Not deleted."));
  expect(mockRouter.back).not.toHaveBeenCalled();
  confirm.mockRestore();
});

test("the list behind follows a favourite, a changed item and a deleted one", async () => {
  const { fetch } = api({
    [`PATCH ${ONE}`]: () => json(200, outfit({ is_favorite: true })),
    "PATCH /api/v1/items/i1": () => json(200, { id: "i1" }),
    "DELETE /api/v1/items/i1": () => new Response(null, { status: 204 }),
  });
  function ItemPageStandIn() {
    const update = useUpdateItem("i1");
    const remove = useDeleteItem("i1");
    return (
      <>
        <Button label="Rename item" onPress={() => update.mutate({})} />
        <Button label="Delete item" onPress={() => remove.mutate()} />
      </>
    );
  }
  await renderSignedIn(
    <>
      <Outfits />
      <OutfitPage />
      <ItemPageStandIn />
    </>,
  );
  await screen.findByRole("button", { name: /^White shirt/ });
  const lists = (count: number) =>
    waitFor(() => expect(listQueries(fetch)).toHaveLength(count));
  await lists(1);
  await fireEvent.press(
    await screen.findByRole("togglebutton", { name: "Favourite" }),
  );
  await lists(2);
  await fireEvent.press(screen.getByRole("button", { name: "Rename item" }));
  await lists(3);
  await fireEvent.press(screen.getByRole("button", { name: "Delete item" }));
  await lists(4);
});

test("a wear that's saved keeps the page when the refresh after it fails", async () => {
  let down = false;
  api({
    [`GET ${ONE}`]: () =>
      down
        ? json(500, { error: { code: "internal", message: "Down." } })
        : json(200, outfit()),
    [WEAR]: () => {
      down = true;
      return json(201, { id: "w1" });
    },
  });
  await renderSignedIn(<OutfitPage />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "I wore this today" }),
  );
  await waitFor(() => expect(toast.success).toHaveBeenCalled());
  await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
  expect(screen.getByText("Clear contrast.")).toBeOnTheScreen();
  expect(screen.queryByText("Couldn't load this outfit")).toBeNull();
});

test("a day the API refuses says why by the field", async () => {
  api({
    [WEAR]: () =>
      json(422, {
        error: {
          code: "invalid_input",
          message: "Check the highlighted fields.",
          fields: { worn_on: "Choose a day from 2000 onwards." },
        },
      }),
  });
  await renderSignedIn(<OutfitPage />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "Another day" }),
  );
  await fireEvent.changeText(screen.getByTestId("worn-day"), "1999-01-01");
  await fireEvent.press(screen.getByRole("button", { name: "Mark as worn" }));
  expect(
    await screen.findByText("Choose a day from 2000 onwards."),
  ).toBeOnTheScreen();
});

test("an outfit with a deleted piece says so and still shows its name", async () => {
  api({
    [`GET ${ONE}`]: () =>
      json(
        200,
        outfit({
          complete: false,
          pieces: [
            piece("top", "White shirt"),
            piece("bottom", "Navy chinos", true),
          ],
        }),
      ),
  });
  await renderSignedIn(<OutfitPage />);
  expect(
    await screen.findByLabelText("A piece of this outfit was deleted."),
  ).toBeOnTheScreen();
  expect(screen.getByText("Navy chinos")).toBeOnTheScreen();
  expect(screen.getByText("Removed")).toBeOnTheScreen();
});

test("an outfit that isn't there, or isn't yours, says so", async () => {
  api({
    [`GET ${ONE}`]: () =>
      json(404, { error: { code: "outfit_not_found", message: "No." } }),
  });
  await renderSignedIn(<OutfitPage />);
  expect(
    await screen.findByText("That outfit doesn't exist"),
  ).toBeOnTheScreen();
});
