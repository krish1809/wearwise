import {
  InfiniteQueryObserver,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Alert as NativeAlert } from "react-native";

import Wardrobe from "../../app/(tabs)/wardrobe";
import ItemPage from "../../app/item/[id]";
import { AuthProvider, type User, useAuth } from "../auth/AuthProvider";
import { refreshStore } from "../auth/refreshStore";
import { resetSession, startSession } from "../auth/session";
import { Button, toast } from "../components";
import { askForMore } from "../lib/askForMore";
import { todayIso } from "../lib/dates";
import { json, network } from "../test/network";
import { REFERENCE } from "../test/profileData";
import { renderThemed } from "../test/render";
import { useUpdateItem } from "../wardrobe/wardrobe";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockCanGoBack = true;
let mockFocused = true;
jest.mock("expo-router", () => ({
  useRouter: () => ({ ...mockRouter, canGoBack: () => mockCanGoBack }),
  useLocalSearchParams: () => ({ id: "i1" }),
  useNavigation: () => ({ isFocused: () => mockFocused }),
}));

const USER: User = {
  id: "u1",
  email: "sam@example.com",
  name: "Sam Lee",
  onboarding_completed: true,
  is_demo: false,
  created_at: "2026-12-19T10:00:00Z",
  demo_ends_at: null,
};

const CATEGORIES = [
  {
    id: "shirt",
    name: "Shirt",
    group: "tops",
    slot: "top",
    sections: ["menswear"],
    custom: false,
  },
];

function summary(id: string, name: string, overrides = {}) {
  return {
    id,
    display_name: name,
    category_id: "shirt",
    slot: "top",
    color_primary: "navy",
    color_hex: null,
    status: "available",
    archived: false,
    photo: null,
    ...overrides,
  };
}

function detail(overrides = {}) {
  return {
    ...summary("i1", "Navy oxford shirt"),
    brand: "Uniqlo",
    size_label: "M",
    color_secondary: null,
    pattern: "solid",
    fabric: "cotton",
    fit: "slim",
    formality: 3,
    seasons: [],
    occasion_ids: ["college"],
    style_tags: [],
    price: 199_900,
    purchased_on: null,
    wears_before_wash: 2,
    wears_since_wash: 1,
    wear_count: 4,
    last_worn_on: "2026-12-01",
    notes: null,
    set_id: null,
    set_members: [],
    ...overrides,
  };
}

const page = (
  items: unknown[],
  total = items.length,
  next: string | null = null,
) => json(200, { items, total, next_cursor: next });

function api(overrides: Parameters<typeof network>[0] = {}) {
  return network({
    "GET /api/v1/auth/me": () => json(200, USER),
    "GET /api/v1/reference": () => json(200, REFERENCE),
    "GET /api/v1/categories": () => json(200, CATEGORIES),
    "GET /api/v1/items": () => page([]),
    "GET /api/v1/items/i1": () => json(200, detail()),
    "GET /api/v1/outfits": () => json(200, { outfits: [], next_cursor: null }),
    ...overrides,
  });
}

function SignedInOnly({ children }: { children: ReactElement }) {
  const { state } = useAuth();
  return state.status === "signed-in" ? children : null;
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
    <QueryClientProvider client={client}>
      <AuthProvider>
        <SignedInOnly>{ui}</SignedInOnly>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

/** The query string of each request to the items list, in order. */
function itemQueries(fetch: jest.Mock): URLSearchParams[] {
  return fetch.mock.calls
    .map(([request]) => (request as Request).url)
    .filter((url) => url.includes("/api/v1/items?"))
    .map((url) => new URLSearchParams(url.split("?")[1]));
}

beforeEach(async () => {
  resetSession();
  await refreshStore.clear();
  jest.clearAllMocks();
  mockCanGoBack = true;
  mockFocused = true;
});

test("the wardrobe lists items with their colour and category, and opens one", async () => {
  api({
    "GET /api/v1/items": () =>
      page([
        summary("i1", "Navy oxford shirt"),
        summary("i2", "Grey tee", { status: "laundry" }),
      ]),
  });
  await renderSignedIn(<Wardrobe />);

  expect(await screen.findByText("2 items")).toBeOnTheScreen();
  expect(
    screen.getByRole("button", {
      name: "Grey tee, In the laundry · Navy · Shirt",
    }),
  ).toBeOnTheScreen();

  await fireEvent.press(
    screen.getByRole("button", { name: "Navy oxford shirt, Navy · Shirt" }),
  );
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: "/item/[id]",
    params: { id: "i1" },
  });
});

test("search waits for a pause, then asks the API", async () => {
  jest.useFakeTimers();
  try {
    const { fetch } = api();
    await renderSignedIn(<Wardrobe />);
    await screen.findByText("Your wardrobe is empty");

    await fireEvent.changeText(
      screen.getByLabelText("Search your wardrobe"),
      "oxford",
    );
    expect(itemQueries(fetch).some((q) => q.get("q") === "oxford")).toBe(false);
    await act(async () => {
      jest.advanceTimersByTime(300);
    });

    await waitFor(() =>
      expect(itemQueries(fetch).some((q) => q.get("q") === "oxford")).toBe(
        true,
      ),
    );
    expect(await screen.findByText("Nothing matches")).toBeOnTheScreen();
  } finally {
    jest.useRealTimers();
  }
});

test("filters from the sheet show as chips, and Clear all removes them", async () => {
  const { fetch } = api();
  await renderSignedIn(<Wardrobe />);
  await screen.findByText("Your wardrobe is empty");

  await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
  await fireEvent.press(screen.getByRole("togglebutton", { name: "Tops" }));
  await fireEvent.press(screen.getByRole("togglebutton", { name: "Navy" }));
  await fireEvent.press(screen.getByRole("button", { name: "Show 0 items" }));

  await waitFor(() => {
    const last = itemQueries(fetch).at(-1)!;
    expect(last.getAll("group")).toEqual(["tops"]);
    expect(last.getAll("color")).toEqual(["navy"]);
  });
  expect(screen.getByRole("button", { name: "Remove Tops" })).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Filters (2)" })).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("button", { name: "Clear all" }));
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Remove Tops" })).toBeNull(),
  );
  expect(itemQueries(fetch).at(-1)!.getAll("group")).toEqual([]);
});

test("scrolling to the end loads the next page", async () => {
  const first = Array.from({ length: 2 }, (_, i) =>
    summary(`a${i}`, `Shirt ${i}`),
  );
  const { fetch } = api({
    "GET /api/v1/items": () => page(first, 3, "next-page"),
  });
  fetch.mockImplementation(async (request: Request) => {
    const url = request.url;
    if (url.includes("/api/v1/items?") && url.includes("cursor=next-page"))
      return page([summary("a2", "Shirt 2")], 3);
    if (url.includes("/api/v1/items?")) return page(first, 3, "next-page");
    if (url.endsWith("/api/v1/auth/me")) return json(200, USER);
    if (url.endsWith("/api/v1/reference")) return json(200, REFERENCE);
    if (url.endsWith("/api/v1/categories")) return json(200, CATEGORIES);
    throw new Error(`No answer for ${url}`);
  });
  await renderSignedIn(<Wardrobe />);
  expect(await screen.findByText("3 items")).toBeOnTheScreen();

  await fireEvent(screen.getByTestId("wardrobe-list"), "endReached");

  expect(await screen.findByText("Shirt 2")).toBeOnTheScreen();
  expect(
    itemQueries(fetch).filter((q) => q.get("cursor") === "next-page"),
  ).toHaveLength(1);
});

test("a failed next page asks once, then waits for the person", async () => {
  const { fetch } = api({
    "GET /api/v1/items": () => {
      const cursor = itemQueries(fetch).at(-1)?.get("cursor");
      if (!cursor) return page([summary("i1", "Navy shirt")], 2, "next");
      return down
        ? json(500, { error: { code: "internal", message: "Down." } })
        : page([summary("i2", "Grey tee")], 2);
    },
  });
  let down = true;
  await renderSignedIn(<Wardrobe />);
  await screen.findByText("Navy shirt");
  const more = () =>
    itemQueries(fetch).filter((query) => query.get("cursor")).length;

  await fireEvent(screen.getByTestId("wardrobe-list"), "endReached");
  expect(
    await screen.findByText("Couldn't load more items."),
  ).toBeOnTheScreen();
  await fireEvent(screen.getByTestId("wardrobe-list"), "endReached");
  expect(more()).toBe(1);

  down = false;
  await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Grey tee")).toBeOnTheScreen();
  expect(more()).toBe(2);
});

test("a list drawn before its next page failed doesn't ask for it again", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  const queryKey = ["list"];
  const queryFn = jest.fn(async ({ pageParam }: { pageParam: number }) => {
    if (pageParam > 1) throw new Error("Down.");
    return pageParam;
  });
  const list = new InfiniteQueryObserver(client, {
    queryKey,
    queryFn,
    initialPageParam: 1,
    getNextPageParam: (page: number) => page + 1,
  });
  await list.refetch();
  const drawn = list.getCurrentResult();

  askForMore(client, queryKey, drawn);
  askForMore(client, queryKey, drawn);
  await waitFor(() =>
    expect(list.getCurrentResult().isFetchNextPageError).toBe(true),
  );
  askForMore(client, queryKey, drawn);

  // The first page, and one try at the second.
  expect(queryFn).toHaveBeenCalledTimes(2);
  expect(drawn.isFetchNextPageError).toBe(false);
});

test("a delete that ends after they left doesn't move them", async () => {
  const confirm = jest.spyOn(NativeAlert, "alert");
  api({
    "DELETE /api/v1/items/i1": () => new Response(null, { status: 204 }),
  });
  await renderSignedIn(<ItemPage />);
  await fireEvent.press(await screen.findByRole("button", { name: "Delete" }));
  mockFocused = false;
  await act(async () => {
    confirm.mock.calls[0][2]!.find((b) => b.text === "Delete item")!.onPress!();
  });

  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith("Navy oxford shirt deleted"),
  );
  expect(mockRouter.back).not.toHaveBeenCalled();
});

test("the item page shows its facts and wear", async () => {
  api();
  await renderSignedIn(<ItemPage />);

  expect(
    await screen.findByRole("header", { name: "Navy oxford shirt" }),
  ).toBeOnTheScreen();
  expect(screen.getByText("Uniqlo")).toBeOnTheScreen();
  expect(screen.getByText("₹1,999")).toBeOnTheScreen();
  expect(screen.getByText("College / everyday")).toBeOnTheScreen();
  expect(
    screen.getByText(/^Worn 4 times, last on .* 1 of 2 wears before a wash\.$/),
  ).toBeOnTheScreen();
});

test("an item can be marked as worn, and opens the wear log", async () => {
  const { bodies } = api({
    "POST /api/v1/wear-logs": () => json(201, { id: "w1" }),
  });
  await renderSignedIn(<ItemPage />);

  await fireEvent.press(
    await screen.findByRole("button", { name: "I wore this today" }),
  );
  await waitFor(() =>
    expect(bodies("POST /api/v1/wear-logs")).toEqual([
      { worn_on: todayIso(), item_ids: ["i1"] },
    ]),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "See the wear log" }),
  );
  expect(mockRouter.push).toHaveBeenCalledWith("/worn");
});

test("an archived item can't be marked as worn", async () => {
  api({
    "GET /api/v1/items/i1": () => json(200, detail({ archived: true })),
  });
  await renderSignedIn(<ItemPage />);

  expect(
    await screen.findByRole("button", { name: "Restore" }),
  ).toBeOnTheScreen();
  expect(
    screen.queryByRole("button", { name: "I wore this today" }),
  ).toBeNull();
});

test("archiving says so and offers Undo", async () => {
  let archived = false;
  const { bodies } = api({
    "GET /api/v1/items/i1": () => json(200, detail({ archived })),
    "POST /api/v1/items/i1/archive": () => {
      archived = true;
      return json(200, detail({ archived }));
    },
  });
  await renderSignedIn(<ItemPage />);

  await fireEvent.press(await screen.findByRole("button", { name: "Archive" }));

  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith(
      "Archived",
      expect.objectContaining({
        action: expect.objectContaining({ label: "Undo" }),
      }),
    ),
  );
  expect(bodies("POST /api/v1/items/i1/archive")).toHaveLength(1);
  expect(
    await screen.findByText(/^Archived: hidden from your wardrobe/),
  ).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Restore" })).toBeOnTheScreen();
});

test("delete asks first, then deletes and goes back", async () => {
  const confirm = jest.spyOn(NativeAlert, "alert");
  const { bodies } = api({
    "DELETE /api/v1/items/i1": () => new Response(null, { status: 204 }),
  });
  await renderSignedIn(<ItemPage />);

  await fireEvent.press(await screen.findByRole("button", { name: "Delete" }));
  expect(bodies("DELETE /api/v1/items/i1")).toHaveLength(0);
  const buttons = confirm.mock.calls[0][2]!;
  expect(confirm.mock.calls[0][0]).toBe("Delete Navy oxford shirt?");
  await act(async () => {
    buttons.find((b) => b.text === "Delete item")!.onPress!();
  });

  await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
  expect(bodies("DELETE /api/v1/items/i1")).toHaveLength(1);
  expect(toast.success).toHaveBeenCalledWith("Navy oxford shirt deleted");
});

test("an item that's gone says so", async () => {
  api({
    "GET /api/v1/items/i1": () =>
      json(404, {
        error: { code: "item_not_found", message: "That item doesn't exist." },
      }),
  });
  await renderSignedIn(<ItemPage />);

  expect(await screen.findByText("That item doesn't exist")).toBeOnTheScreen();
  mockCanGoBack = false;
  await fireEvent.press(
    screen.getByRole("button", { name: "Back to your wardrobe" }),
  );
  expect(mockRouter.replace).toHaveBeenCalledWith("/wardrobe");
});

test("an empty wardrobe offers to add the first item, and Add item is always there", async () => {
  api();
  await renderSignedIn(<Wardrobe />);

  await fireEvent.press(
    await screen.findByRole("button", { name: "Add your first item" }),
  );
  expect(mockRouter.push).toHaveBeenLastCalledWith("/item/new");
  await fireEvent.press(screen.getByRole("button", { name: "Add item" }));
  expect(mockRouter.push).toHaveBeenCalledTimes(2);
});

test("the item page's Edit opens the form", async () => {
  api();
  await renderSignedIn(<ItemPage />);

  await fireEvent.press(await screen.findByRole("button", { name: "Edit" }));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: "/item/edit/[id]",
    params: { id: "i1" },
  });
});

test("an item opens the outfits it goes with, unless it's archived", async () => {
  let archived = false;
  api({ "GET /api/v1/items/i1": () => json(200, detail({ archived })) });
  await renderSignedIn(<ItemPage />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "What goes with this?" }),
  );
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: "/suggest",
    params: { with: "i1" },
  });
  await screen.unmount();

  archived = true;
  await renderSignedIn(<ItemPage />);
  await screen.findByRole("button", { name: "Restore" });
  expect(
    screen.queryByRole("button", { name: "What goes with this?" }),
  ).toBeNull();
});

test("the item page lists the outfits that use it, a page at a time", async () => {
  const outfit = (id: string, name: string) => ({ id, display_name: name });
  const { fetch } = api({
    "GET /api/v1/outfits": (_, url) =>
      url.includes("cursor=next-page")
        ? json(200, { outfits: [outfit("o2", "Diwali")], next_cursor: null })
        : json(200, {
            outfits: [outfit("o1", "College Monday")],
            next_cursor: "next-page",
          }),
  });
  await renderSignedIn(<ItemPage />);

  await fireEvent.press(
    await screen.findByRole("link", { name: "College Monday" }),
  );
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: "/outfit/[id]",
    params: { id: "o1" },
  });
  await fireEvent.press(screen.getByRole("button", { name: "Show more" }));
  expect(await screen.findByRole("link", { name: "Diwali" })).toBeOnTheScreen();

  const asked = fetch.mock.calls
    .map(([request]) => (request as Request).url)
    .filter((url) => url.includes("/api/v1/outfits"));
  expect(asked).toHaveLength(2);
  expect(asked.every((url) => url.includes("item_id=i1"))).toBe(true);
});

test("an item in no outfits has no outfits section", async () => {
  api();
  await renderSignedIn(<ItemPage />);

  expect(
    await screen.findByRole("header", { name: "Matching set" }),
  ).toBeOnTheScreen();
  expect(screen.queryByText("In your outfits")).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Take out of the set" }),
  ).toBeNull();
});

test("a matching set is made, opened, and left", async () => {
  const trousers = summary("i2", "Navy trousers");
  let members: unknown[] = [];
  const { bodies, sent } = api({
    "GET /api/v1/items": () =>
      page([summary("i1", "Navy oxford shirt"), trousers]),
    "GET /api/v1/items/i1": () => json(200, detail({ set_members: members })),
    "POST /api/v1/items/i1/set": () => {
      members = [trousers];
      return json(200, detail({ set_members: members }));
    },
    "DELETE /api/v1/items/i1/set": () => {
      members = [];
      return json(200, detail());
    },
  });
  await renderSignedIn(<ItemPage />);

  await fireEvent.press(
    await screen.findByRole("button", { name: "Make a set" }),
  );
  const other = await screen.findByRole("button", { name: /^Navy trousers, / });
  // The item can't be paired with itself.
  expect(
    screen.queryByRole("button", { name: /^Navy oxford shirt, / }),
  ).toBeNull();
  await fireEvent.press(other);

  await fireEvent.press(
    await screen.findByRole("link", { name: /^Navy trousers, / }),
  );
  expect(bodies("POST /api/v1/items/i1/set")).toEqual([{ item_id: "i2" }]);
  expect(screen.queryByText("Pair with another item")).toBeNull();
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: "/item/[id]",
    params: { id: "i2" },
  });

  await fireEvent.press(
    screen.getByRole("button", { name: "Take out of the set" }),
  );
  expect(
    await screen.findByRole("button", { name: "Make a set" }),
  ).toBeOnTheScreen();
  expect(sent.map((s) => s.route)).toContain("DELETE /api/v1/items/i1/set");
  expect(screen.queryByRole("link", { name: /^Navy trousers, / })).toBeNull();
});

test("a set that's full says so in the sheet, which stays open", async () => {
  const message = "A matching set can have up to 6 items.";
  api({
    "GET /api/v1/items": () => page([summary("i2", "Navy trousers")]),
    "POST /api/v1/items/i1/set": () =>
      json(409, { error: { code: "set_too_large", message } }),
  });
  await renderSignedIn(<ItemPage />);

  await fireEvent.press(
    await screen.findByRole("button", { name: "Make a set" }),
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: /^Navy trousers, / }),
  );

  expect(await screen.findByText(message)).toBeOnTheScreen();
  expect(screen.getByText("Pair with another item")).toBeOnTheScreen();
});

test("a set partner's page shows a piece's new name after it's edited", async () => {
  let name = "Navy trousers";
  api({
    "GET /api/v1/items/i1": () =>
      json(200, detail({ set_members: [summary("i2", name)] })),
    "PATCH /api/v1/items/i2": () => {
      name = "Ink trousers";
      return json(200, detail(summary("i2", name)));
    },
  });
  // The partner's page stays open underneath while the piece is changed on its own page.
  function Rename() {
    const update = useUpdateItem("i2");
    return (
      <Button label="Rename" onPress={() => update.mutate({ name: "x" })} />
    );
  }
  await renderSignedIn(
    <>
      <ItemPage />
      <Rename />
    </>,
  );
  await screen.findByRole("link", { name: /^Navy trousers, / });
  await fireEvent.press(screen.getByRole("button", { name: "Rename" }));

  expect(
    await screen.findByRole("link", { name: /^Ink trousers, / }),
  ).toBeOnTheScreen();
});

test("the item stays on screen when only a refresh fails after a save", async () => {
  let loads = 0;
  api({
    "GET /api/v1/items/i1": () => {
      loads += 1;
      if (loads > 1) throw new TypeError("Network request failed");
      return json(200, detail({ set_members: [summary("i2", "Trousers")] }));
    },
    "DELETE /api/v1/items/i1/set": () => json(200, detail()),
  });
  await renderSignedIn(<ItemPage />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "Take out of the set" }),
  );

  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith("Taken out of the set"),
  );
  expect(loads).toBeGreaterThan(1);
  expect(screen.queryByText("Couldn't load this item")).toBeNull();
  expect(screen.getByRole("button", { name: "Make a set" })).toBeOnTheScreen();
});

test("outfits that can't load say so, and offer another try", async () => {
  let down = true;
  api({
    "GET /api/v1/outfits": () => {
      if (down) throw new TypeError("Network request failed");
      return json(200, {
        outfits: [{ id: "o1", display_name: "College Monday" }],
        next_cursor: null,
      });
    },
  });
  await renderSignedIn(<ItemPage />);
  expect(
    await screen.findByText("Couldn't load the outfits that use this item."),
  ).toBeOnTheScreen();
  down = false;
  await fireEvent.press(screen.getByRole("button", { name: "Try again" }));

  expect(
    await screen.findByRole("link", { name: "College Monday" }),
  ).toBeOnTheScreen();
});

test.each([
  ["succeeds", 200],
  ["fails", 409],
])(
  "adding to a set that %s after Close leaves the reopened sheet alone",
  async (_, status) => {
    const message = "A matching set can have up to 6 items.";
    let finish = (_: Response) => {};
    api({
      "GET /api/v1/items": () => page([summary("i2", "Navy trousers")]),
      "POST /api/v1/items/i1/set": () =>
        new Promise<Response>((resolve) => (finish = resolve)),
    });
    await renderSignedIn(<ItemPage />);
    await fireEvent.press(
      await screen.findByRole("button", { name: "Make a set" }),
    );
    await fireEvent.press(
      await screen.findByRole("button", { name: /^Navy trousers, / }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    await fireEvent.press(screen.getByRole("button", { name: "Make a set" }));
    await act(async () =>
      finish(
        status === 200
          ? json(200, detail())
          : json(status, { error: { code: "set_too_large", message } }),
      ),
    );

    await waitFor(() =>
      status === 200
        ? expect(toast.success).toHaveBeenCalledWith("Added to the set")
        : expect(toast.error).toHaveBeenCalledWith(message),
    );
    expect(screen.getByText("Pair with another item")).toBeOnTheScreen();
  },
);
