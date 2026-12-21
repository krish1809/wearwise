import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import type { ReactNode } from "react";
import { AccessibilityInfo } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { createGestureController } from "react-native-gesture-handler/jest-utils";

import Suggest from "../../app/suggest";
import { resetSession, startSession } from "../auth/session";
import { Button, toast } from "../components";
import { todayIso } from "../lib/dates";
import { useDeleteOutfit } from "../outfits/outfits";
import { swipeSide } from "../outfits/Swipeable";
import type { Suggestion, Suggestions } from "../outfits/suggestions";
import { profileQueryKey } from "../profile/profile";
import { json, network } from "../test/network";
import { makeProfile, REFERENCE } from "../test/profileData";
import { renderThemed } from "../test/render";

const mockPush = jest.fn();
let mockParams: { with?: string } = {};
jest.mock("expo-router", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: () => true,
  }),
  useLocalSearchParams: () => mockParams,
}));

const SUGGEST = "POST /api/v1/outfits/suggest";
const RATE = "POST /api/v1/suggestions/s1/feedback";
const UNRATE = "DELETE /api/v1/suggestions/s1/feedback";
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

function suggestion(overrides: Partial<Suggestion> = {}): Suggestion {
  return {
    id: "s1",
    kind: "occasion",
    template_id: "separates",
    occasion_id: "college",
    season: "summer",
    score: 0.86,
    compromise: false,
    engine_version: "1.0",
    pieces: [
      piece("shirt", "top", "White shirt"),
      piece("chinos", "bottom", "Beige chinos"),
      piece("loafers", "footwear", "Brown loafers"),
    ],
    reasons: [
      { code: "a", kind: "positive", text: "Neutrals with clear contrast." },
      { code: "b", kind: "caution", text: "You wore the loafers yesterday." },
    ],
    rating: null,
    saved_outfit_id: null,
    worn_on: null,
    stale: false,
    ...overrides,
  };
}

const answer = (overrides: Partial<Suggestions> = {}) =>
  json(200, {
    suggestions: [suggestion()],
    season: "summer",
    compromise: false,
    missing: [],
    note: null,
    ...overrides,
  });

function api(overrides: Parameters<typeof network>[0] = {}) {
  return network({
    "GET /api/v1/reference": () => json(200, REFERENCE),
    "GET /api/v1/profile": () =>
      json(200, makeProfile({ occasion_ids: ["college"] })),
    [SUGGEST]: () => answer(),
    [RATE]: (body) =>
      json(
        200,
        suggestion({
          rating: (body as { verdict: "like" | "dislike" }).verdict,
        }),
      ),
    [UNRATE]: () => json(200, suggestion()),
    ...overrides,
  });
}

async function renderSuggest(beside: ReactNode = null) {
  await startSession({ access_token: "access-1", refresh_token: "refresh-1" });
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  await renderThemed(
    <QueryClientProvider client={client}>
      <GestureHandlerRootView>
        <Suggest />
        {beside}
      </GestureHandlerRootView>
    </QueryClientProvider>,
  );
  return client;
}

/** A finger moving across the outfit and letting go. */
async function swipe(translationX: number, translationY = 0) {
  const finger = createGestureController("swipe-s1");
  const at = { translationX, translationY };
  await act(async () => {
    finger.begin();
    finger.activate(at);
    finger.update(at);
    finger.end(at);
  });
}

beforeEach(() => {
  resetSession();
  jest.clearAllMocks();
  mockParams = {};
});

test("suggests at once for the person's first occasion, with the reasons", async () => {
  const { bodies } = api();
  await renderSuggest();

  expect(await screen.findByRole("header", { name: NAME })).toBeOnTheScreen();
  expect(bodies(SUGGEST)).toEqual([
    {
      occasion_id: "college",
      season: null,
      style_id: null,
      anchor_item_ids: [],
      count: 6,
    },
  ]);
  expect(screen.getByText("1 outfit. Season: Summer.")).toBeOnTheScreen();
  expect(screen.getByText("For college / everyday")).toBeOnTheScreen();
  expect(
    screen.getByLabelText("Worth knowing: You wore the loafers yesterday."),
  ).toBeOnTheScreen();
});

test("with no occasion known, it asks for one and sends nothing until then", async () => {
  const { bodies } = api({
    "GET /api/v1/profile": () => json(200, makeProfile()),
  });
  await renderSuggest();

  const button = await screen.findByRole("button", { name: "Suggest outfits" });
  expect(button).toBeDisabled();
  expect(bodies(SUGGEST)).toHaveLength(0);

  await fireEvent.press(
    screen.getByRole("button", { name: "Occasion: not chosen" }),
  );
  await fireEvent.press(
    screen.getByRole("radio", { name: "College / everyday" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Suggest outfits" }),
  );
  expect(await screen.findByRole("header", { name: NAME })).toBeOnTheScreen();
  expect(bodies(SUGGEST)).toMatchObject([{ occasion_id: "college" }]);
});

test("built around a piece, it suggests with no occasion", async () => {
  mockParams = { with: "shirt" };
  const { bodies } = api({
    "GET /api/v1/items/shirt": () =>
      json(200, piece("shirt", "top", "White shirt").item),
  });
  await renderSuggest();

  expect(await screen.findByText("Built around")).toBeOnTheScreen();
  await screen.findByRole("header", { name: NAME });
  expect(bodies(SUGGEST)).toMatchObject([
    { occasion_id: null, anchor_item_ids: ["shirt"] },
  ]);
});

test("a swipe sends exactly what the buttons send", async () => {
  const { bodies } = api();
  await renderSuggest();

  await fireEvent.press(
    await screen.findByRole("button", { name: `Like ${NAME}` }),
  );
  await screen.findByRole("button", { name: `Liked ${NAME}` });
  await fireEvent.press(
    screen.getByRole("button", { name: `Dislike ${NAME}` }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Send dislike" }));
  await screen.findByRole("button", { name: `Disliked ${NAME}` });

  await swipe(150);
  await screen.findByRole("button", { name: `Liked ${NAME}` });
  await swipe(-150);
  await screen.findByRole("button", { name: `Disliked ${NAME}` });

  const [like, dislike, swipedRight, swipedLeft] = bodies(RATE);
  expect(like).toEqual({ verdict: "like" });
  expect(dislike).toEqual({ verdict: "dislike", reason: null, item_id: null });
  expect(swipedRight).toEqual(like);
  expect(swipedLeft).toEqual(dislike);
  // One light tap for each swipe that counts.
  expect(Haptics.selectionAsync).toHaveBeenCalledTimes(2);
});

test("a slip can be undone", async () => {
  const { bodies } = api();
  await renderSuggest();
  await screen.findByRole("header", { name: NAME });

  await swipe(-150);
  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith("Disliked", expect.anything()),
  );
  const { action } = jest.mocked(toast.success).mock.calls[0][1] as unknown as {
    action: { onClick: () => void };
  };
  await act(async () => action.onClick());

  expect(
    await screen.findByRole("button", { name: `Dislike ${NAME}` }),
  ).toBeOnTheScreen();
  expect(bodies(UNRATE)).toHaveLength(1);
});

test("a short move, or one that's mostly up and down, rates nothing", async () => {
  const { bodies } = api();
  await renderSuggest();
  await screen.findByRole("header", { name: NAME });

  await swipe(60);
  await swipe(120, 200);

  expect(bodies(RATE)).toHaveLength(0);
  expect(Haptics.selectionAsync).not.toHaveBeenCalled();
  expect([swipeSide(71, 0), swipeSide(72, 0), swipeSide(-72, 0)]).toEqual([
    null,
    "like",
    "dislike",
  ]);
});

test("a dislike about one piece asks which", async () => {
  const { bodies } = api();
  await renderSuggest();

  await fireEvent.press(
    await screen.findByRole("button", { name: `Dislike ${NAME}` }),
  );
  await fireEvent.press(
    screen.getByRole("radio", { name: "I don't like one of the pieces" }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Send dislike" }));
  expect(screen.getByRole("alert")).toHaveAccessibleName(
    "Choose the piece you don't like.",
  );
  expect(bodies(RATE)).toHaveLength(0);

  await fireEvent.press(screen.getByRole("radio", { name: "Brown loafers" }));
  await fireEvent.press(screen.getByRole("button", { name: "Send dislike" }));
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Send dislike" })).toBeNull(),
  );
  expect(bodies(RATE)).toEqual([
    { verdict: "dislike", reason: "item", item_id: "loafers" },
  ]);
});

test("a saved suggestion opens its outfit, and a worn one can't be sent twice", async () => {
  const save = "POST /api/v1/suggestions/s1/save";
  const wear = "POST /api/v1/suggestions/s1/wear";
  const { bodies } = api({
    [save]: () => json(201, { id: "o1" }),
    [wear]: () => json(201, { id: "w1", worn_on: todayIso() }),
  });
  await renderSuggest();

  await fireEvent.press(
    await screen.findByRole("button", { name: "Save outfit" }),
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: "Saved: view outfit" }),
  );
  expect(mockPush).toHaveBeenCalledWith({
    pathname: "/outfit/[id]",
    params: { id: "o1" },
  });
  await fireEvent.press(
    screen.getByRole("button", { name: "I wore this today" }),
  );
  expect(
    await screen.findByRole("button", { name: "Worn today" }),
  ).toBeDisabled();
  expect(bodies(save)).toEqual([{}]);
  expect(bodies(wear)).toEqual([{ worn_on: todayIso() }]);
});

test("once its outfit is deleted, a suggestion can be saved again", async () => {
  api({
    "POST /api/v1/suggestions/s1/save": () => json(201, { id: "o1" }),
    "DELETE /api/v1/outfits/o1": () => new Response(null, { status: 204 }),
  });
  function OutfitPageStandIn() {
    const remove = useDeleteOutfit("o1");
    return <Button label="Delete outfit" onPress={() => remove.mutate()} />;
  }
  await renderSuggest(<OutfitPageStandIn />);

  await fireEvent.press(
    await screen.findByRole("button", { name: "Save outfit" }),
  );
  await screen.findByRole("button", { name: "Saved: view outfit" });
  await fireEvent.press(screen.getByRole("button", { name: "Delete outfit" }));

  expect(
    await screen.findByRole("button", { name: "Save outfit" }),
  ).toBeOnTheScreen();
  expect(
    screen.queryByRole("button", { name: "Saved: view outfit" }),
  ).toBeNull();
});

test("rating, saving and wearing at once all count, whichever answers last", async () => {
  const later: Record<string, (answer: Response) => void> = {};
  const wait = (name: string) => () =>
    new Promise<Response>((resolve) => (later[name] = resolve));
  api({
    [RATE]: wait("rate"),
    "POST /api/v1/suggestions/s1/save": wait("save"),
    "POST /api/v1/suggestions/s1/wear": wait("wear"),
  });
  await renderSuggest();

  await fireEvent.press(
    await screen.findByRole("button", { name: `Like ${NAME}` }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Save outfit" }));
  await fireEvent.press(
    screen.getByRole("button", { name: "I wore this today" }),
  );
  await waitFor(() => expect(Object.keys(later)).toHaveLength(3));

  await act(async () => later.save(json(201, { id: "o1" })));
  await screen.findByRole("button", { name: "Saved: view outfit" });
  await act(async () =>
    later.wear(json(201, { id: "w1", worn_on: todayIso() })),
  );
  await screen.findByRole("button", { name: "Worn today" });
  // Read by the API before the save, so it doesn't know of it.
  await act(async () => later.rate(json(200, suggestion({ rating: "like" }))));

  await screen.findByRole("button", { name: `Liked ${NAME}` });
  expect(
    screen.getByRole("button", { name: "Saved: view outfit" }),
  ).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Worn today" })).toBeOnTheScreen();
});

test("a swipe keeps a dislike's reason: the same way sends nothing, and Undo puts it back", async () => {
  const { bodies } = api();
  await renderSuggest();

  await fireEvent.press(
    await screen.findByRole("button", { name: `Dislike ${NAME}` }),
  );
  await fireEvent.press(
    screen.getByRole("radio", { name: "The colours don't work" }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Send dislike" }));
  await screen.findByRole("button", { name: `Disliked ${NAME}` });
  const reasoned = { verdict: "dislike", reason: "colors", item_id: null };

  await swipe(-150);
  expect(bodies(RATE)).toEqual([reasoned]);

  await swipe(150);
  await screen.findByRole("button", { name: `Liked ${NAME}` });
  const { action } = jest.mocked(toast.success).mock.calls[0][1] as unknown as {
    action: { onClick: () => void };
  };
  await act(async () => action.onClick());
  await screen.findByRole("button", { name: `Disliked ${NAME}` });
  expect(bodies(RATE)).toEqual([reasoned, { verdict: "like" }, reasoned]);

  // An old Undo doesn't touch what was said since.
  await act(async () => action.onClick());
  expect(bodies(RATE)).toHaveLength(3);
});

test("a refresh that fails in the background keeps the outfits", async () => {
  let down = false;
  api({
    "GET /api/v1/profile": () =>
      down
        ? json(500, { error: { code: "internal", message: "Server down." } })
        : json(200, makeProfile({ occasion_ids: ["college"] })),
  });
  const client = await renderSuggest();
  await screen.findByRole("header", { name: NAME });

  down = true;
  await act(async () => {
    await client.refetchQueries({ queryKey: profileQueryKey });
    // The screen hears of it a moment after the query settles.
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  expect(client.getQueryState(profileQueryKey)?.status).toBe("error");
  expect(screen.getByRole("header", { name: NAME })).toBeOnTheScreen();
});

test("a rating that fails says why and changes nothing", async () => {
  api({
    [RATE]: () =>
      json(500, { error: { code: "internal", message: "Something broke." } }),
  });
  await renderSuggest();

  await fireEvent.press(
    await screen.findByRole("button", { name: `Like ${NAME}` }),
  );
  await waitFor(() =>
    expect(toast.error).toHaveBeenCalledWith("Something broke."),
  );
  expect(
    screen.getByRole("button", { name: `Like ${NAME}` }),
  ).toBeOnTheScreen();
});

test("when nothing fits, it says what's missing and offers to add an item", async () => {
  const said = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
  api({
    [SUGGEST]: () =>
      answer({
        suggestions: [],
        missing: [
          { slot: "footwear", code: "none", text: "You have no shoes yet." },
        ] as Suggestions["missing"],
      }),
  });
  await renderSuggest();

  expect(await screen.findByText("You have no shoes yet.")).toBeOnTheScreen();
  expect(said).toHaveBeenCalledWith(
    "No outfit fits yet. You have no shoes yet.",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Add an item" }));
  expect(mockPush).toHaveBeenCalledWith("/item/new");
});

test("a failed request can be tried again", async () => {
  let failed = false;
  api({
    [SUGGEST]: () => {
      if (failed) return answer();
      failed = true;
      return json(500, {
        error: { code: "internal", message: "Server down." },
      });
    },
  });
  await renderSuggest();

  await fireEvent.press(
    await screen.findByRole("button", { name: "Try again" }),
  );
  expect(await screen.findByRole("header", { name: NAME })).toBeOnTheScreen();
});

test("an outfit whose piece has gone explains instead of offering actions", async () => {
  api({
    [SUGGEST]: () => answer({ suggestions: [suggestion({ stale: true })] }),
  });
  await renderSuggest();

  expect(
    await screen.findByLabelText(/deleted or archived since/),
  ).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Save outfit" })).toBeNull();
});
