import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, Alert as Confirm } from "react-native";

import Stylist from "../../app/stylist";
import { resetSession, startSession } from "../auth/session";
import type { ChatCard, ChatMessage, ThreadDetail } from "../stylist/stylist";
import { json, network } from "../test/network";
import { makeProfile, REFERENCE } from "../test/profileData";
import { renderThemed } from "../test/render";
import { candidate, SHIRT } from "../test/shoppingData";

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  navigate: jest.fn(),
};
jest.mock("expo-router", () => ({
  useRouter: () => ({ ...mockRouter, canGoBack: () => true }),
}));

const STATUS = "GET /api/v1/ai/status";
const THREADS = "GET /api/v1/chat/threads";
const THREAD = "GET /api/v1/chat/threads/t1";
const SEND = "POST /api/v1/chat/messages";
const CONFIRM = "POST /api/v1/chat/actions/a1/confirm";
const CANCEL = "POST /api/v1/chat/actions/a1/cancel";
const DELETE = "DELETE /api/v1/chat/threads/t1";

const QUESTION = "What should I wear to college tomorrow?";
const AT = "2026-10-20T10:00:00Z";
const T1 = { id: "t1", title: "College", updated_at: AT };

const ACTION: NonNullable<ChatCard["action"]> = {
  id: "a1",
  kind: "save_outfit",
  status: "pending",
  summary: "Save outfit: White shirt",
  items: [SHIRT],
  result: {},
};

function card(overrides: Partial<ChatCard>): ChatCard {
  return { type: "item", items: [], removed: false, ...overrides };
}

function message(overrides: Partial<ChatMessage>): ChatMessage {
  return {
    id: "m1",
    role: "user",
    text: QUESTION,
    cards: [],
    created_at: AT,
    ...overrides,
  };
}

// Made up for tests, as the website's stylist-content.test.tsx.
const answer = (cards: ChatCard[] = []) => [
  message({}),
  message({
    id: "m2",
    role: "assistant",
    text: "Your white shirt is a safe start.",
    cards,
  }),
];

function api(overrides: Parameters<typeof network>[0] = {}) {
  return network({
    "GET /api/v1/reference": () => json(200, REFERENCE),
    "GET /api/v1/profile": () => json(200, makeProfile()),
    [STATUS]: () => json(200, { available: true, reason: null }),
    [THREADS]: () => json(200, []),
    [THREAD]: () => json(200, { ...T1, messages: answer() }),
    ...overrides,
  });
}

async function renderStylist() {
  await startSession({ access_token: "access-1", refresh_token: "refresh-1" });
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: 1000 },
      mutations: { gcTime: Infinity },
    },
  });
  await renderThemed(
    <QueryClientProvider client={client}>
      <Stylist />
    </QueryClientProvider>,
  );
}

const press = async (name: string | RegExp) =>
  fireEvent.press(await screen.findByRole("button", { name }));

beforeEach(() => {
  resetSession();
  jest.clearAllMocks();
});
afterEach(() => jest.restoreAllMocks());

test("says plainly when the stylist is switched off", async () => {
  api({ [STATUS]: () => json(200, { available: false, reason: "off" }) });
  await renderStylist();

  expect(await screen.findByText("The stylist is resting")).toBeOnTheScreen();
  expect(screen.getByText(/isn't switched on/)).toBeOnTheScreen();
  expect(screen.queryByLabelText("Message")).toBeNull();
});

test("asks, says the answer aloud, shows its cards, and confirms a proposal", async () => {
  const said = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
  const { bodies, sent } = api({
    [SEND]: () =>
      json(200, {
        thread: T1,
        messages: answer([
          card({ items: [SHIRT] }),
          card({ type: "outfit", items: [SHIRT] }),
          card({
            type: "candidate",
            candidate: candidate({ verdict: "buy" }),
          }),
          card({ removed: true }),
          card({ type: "action", action: ACTION }),
        ]),
      }),
    [CONFIRM]: () =>
      json(200, { ...ACTION, status: "done", result: { outfit_id: "o1" } }),
  });
  await renderStylist();
  await press(QUESTION);

  expect(
    await screen.findByLabelText(
      "The stylist said: Your white shirt is a safe start.",
    ),
  ).toBeOnTheScreen();
  expect(bodies(SEND)).toEqual([{ thread_id: null, text: QUESTION }]);
  expect(said).toHaveBeenCalledWith(
    "The stylist said: Your white shirt is a safe start.",
  );
  expect(screen.getByTestId("outfit-board")).toBeOnTheScreen();
  expect(
    screen.getByRole("button", { name: "Navy chinos, Buy" }),
  ).toBeOnTheScreen();
  expect(
    screen.getByText("No longer in your wardrobe or list."),
  ).toBeOnTheScreen();
  await press("White shirt");
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: "/item/[id]",
    params: { id: "shirt" },
  });

  // Nothing is changed until it's confirmed.
  expect(sent.map((s) => s.route)).not.toContain(CONFIRM);
  await press("Confirm: Save outfit: White shirt");
  await press("See the outfit");
  expect(mockRouter.navigate).toHaveBeenCalledWith({
    pathname: "/outfit/[id]",
    params: { id: "o1" },
  });
});

test("a proposal can be turned down", async () => {
  api({
    [SEND]: () =>
      json(200, {
        thread: T1,
        messages: answer([card({ type: "action", action: ACTION })]),
      }),
    [CANCEL]: () => json(200, { ...ACTION, status: "cancelled" }),
  });
  await renderStylist();
  await press(QUESTION);
  await press("Not now: Save outfit: White shirt");

  expect(await screen.findByText("Not done.")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: /^Confirm/ })).toBeNull();
});

test("a question that fails goes back in the box, with the reason", async () => {
  api({
    [SEND]: () =>
      json(503, {
        error: { code: "ai_down", message: "The stylist didn't respond." },
      }),
  });
  await renderStylist();

  const box = await screen.findByLabelText("Message");
  expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  await fireEvent.changeText(box, "  Something for a wedding? ");
  await press("Send");

  expect(
    await screen.findByText("The stylist didn't respond."),
  ).toBeOnTheScreen();
  expect(
    screen.getByDisplayValue("Something for a wedding?"),
  ).toBeOnTheScreen();
});

test("a proposal still waiting shows as not done once another message is sent", async () => {
  const later = [
    message({ id: "m3", text: "Something warmer?" }),
    message({ id: "m4", role: "assistant", text: "Then add a jacket." }),
  ];
  const proposed = (status: string) =>
    answer([card({ type: "action", action: { ...ACTION, status } })]);
  let count = 0;
  const { bodies } = api({
    [SEND]: () => {
      count += 1;
      return json(200, {
        thread: T1,
        messages: count === 1 ? proposed("pending") : later,
      });
    },
    // What the server holds: the new message answered the waiting proposal with "not now".
    [THREAD]: (): Response =>
      json(200, {
        ...T1,
        messages:
          count < 2
            ? proposed("pending")
            : [...proposed("cancelled"), ...later],
      } satisfies ThreadDetail),
  });
  await renderStylist();
  await press(QUESTION);
  expect(
    await screen.findByRole("button", { name: /^Confirm/ }),
  ).toBeOnTheScreen();

  await fireEvent.changeText(
    screen.getByLabelText("Message"),
    "Something warmer?",
  );
  await press("Send");

  expect(await screen.findByText("Then add a jacket.")).toBeOnTheScreen();
  expect(await screen.findByText("Not done.")).toBeOnTheScreen();
  expect(bodies(SEND)[1]).toEqual({
    thread_id: "t1",
    text: "Something warmer?",
  });
});

test("an earlier conversation opens again, and is deleted only once that's confirmed", async () => {
  const confirm = jest.spyOn(Confirm, "alert").mockImplementation(() => {});
  let deleted = false;
  const { sent } = api({
    [THREADS]: () => json(200, deleted ? [] : [T1]),
    [DELETE]: () => {
      deleted = true;
      return new Response(null, { status: 204 });
    },
  });
  await renderStylist();
  await press("Conversations");
  await press("Open College");
  expect(
    await screen.findByText("Your white shirt is a safe start."),
  ).toBeOnTheScreen();

  await press("Conversations");
  await press("Delete College");
  expect(sent.map((s) => s.route)).not.toContain(DELETE);
  const buttons = confirm.mock.calls[0][2]!;
  await act(async () => buttons.find((b) => b.text === "Delete")!.onPress!());

  expect(await screen.findByText("No conversations yet.")).toBeOnTheScreen();
  // The one that was open is gone, so a new one is ready.
  await press("Close");
  await waitFor(() => expect(screen.getByText("Try asking")).toBeOnTheScreen());
});

test("a delete that ends after the list is closed still starts a new conversation", async () => {
  const confirm = jest.spyOn(Confirm, "alert").mockImplementation(() => {});
  let finish: (response: Response) => void = () => undefined;
  api({
    [THREADS]: () => json(200, [T1]),
    [DELETE]: () => new Promise<Response>((resolve) => (finish = resolve)),
  });
  await renderStylist();
  await press("Conversations");
  await press("Open College");
  await screen.findByText("Your white shirt is a safe start.");
  await press("Conversations");
  await press("Delete College");
  await act(async () =>
    confirm.mock.calls[0][2]!.find((b) => b.text === "Delete")!.onPress!(),
  );
  await press("Close");
  await act(async () => finish(new Response(null, { status: 204 })));

  expect(await screen.findByText("Try asking")).toBeOnTheScreen();
});

test("what's typed while a question is failing is kept", async () => {
  let answered: (response: Response) => void = () => undefined;
  api({
    [SEND]: () => new Promise<Response>((resolve) => (answered = resolve)),
  });
  await renderStylist();
  await press(QUESTION);
  const box = await screen.findByLabelText("Message");
  await fireEvent.changeText(box, "And for Friday?");
  await act(async () =>
    answered(json(503, { error: { code: "ai_down", message: "No answer." } })),
  );

  expect(await screen.findByText("No answer.")).toBeOnTheScreen();
  expect(screen.getByDisplayValue("And for Friday?")).toBeOnTheScreen();
});

test("a proposal decided without hearing back shows what became of it", async () => {
  const proposed = (status: string) =>
    answer([card({ type: "action", action: { ...ACTION, status } })]);
  let done = false;
  api({
    [SEND]: () => json(200, { thread: T1, messages: proposed("pending") }),
    [THREAD]: () =>
      json(200, { ...T1, messages: proposed(done ? "done" : "pending") }),
    [CONFIRM]: () => {
      done = true;
      return json(503, { error: { code: "down", message: "Lost." } });
    },
  });
  await renderStylist();
  await press(QUESTION);
  await press("Confirm: Save outfit: White shirt");

  expect(await screen.findByText("Done.")).toBeOnTheScreen();
});

test("when the status can't be read, it can be tried again", async () => {
  let failed = false;
  api({
    [STATUS]: () => {
      if (failed) return json(200, { available: true, reason: null });
      failed = true;
      return json(500, {});
    },
  });
  await renderStylist();

  expect(
    await screen.findByText("Couldn't reach the stylist"),
  ).toBeOnTheScreen();
  await press("Try again");
  expect(await screen.findByText("Try asking")).toBeOnTheScreen();
});
