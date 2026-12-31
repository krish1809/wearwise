import { QueryClientProvider } from "@tanstack/react-query";
import { clearSharedPayloads, getSharedPayloads } from "expo-sharing";
import { router, useLocalSearchParams, useRouter } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";
import { Text } from "react-native";

import TabsLayout from "../../app/(tabs)/_layout";
import { redirectSystemPath } from "../../app/+native-intent";
import { queryClient } from "../api/query";
import { AuthGate } from "../auth/AuthGate";
import { AuthProvider, useAuth } from "../auth/AuthProvider";
import { refreshStore } from "../auth/refreshStore";
import { resetSession, startSession } from "../auth/session";
import { toast } from "../components";
import { linkIn } from "../share/opening";
import { ThemeProvider } from "../theme";

jest.mock("expo-sharing", () => ({
  getSharedPayloads: jest.fn(() => []),
  clearSharedPayloads: jest.fn(),
}));

const SHARE = "wearwise://expo-sharing";
const LINK = "https://shop.example.com/p/1?size=M&ref=app";

/** Another app shares this text: the phone hands it over once, until it's cleared. */
function share(value: string, initial: boolean) {
  jest
    .mocked(getSharedPayloads)
    .mockReturnValue([{ value, shareType: "text", mimeType: "text/plain" }]);
  return redirectSystemPath({ path: SHARE, initial });
}

function Layout() {
  return (
    <ThemeProvider initialPreference="light">
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AuthGate />
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

function ShoppingNew() {
  const { link } = useLocalSearchParams<{ link?: string }>();
  return <Text>Buying {link}</Text>;
}

function OnboardingStandIn() {
  const { finishedOnboarding } = useAuth();
  const router = useRouter();
  return (
    <Text
      onPress={() => {
        finishedOnboarding();
        router.replace("/");
      }}
    >
      Onboarding screen
    </Text>
  );
}

// The real gate, router and tabs, with stand-in screens.
const blank = () => null;
const routes = {
  _layout: Layout,
  "(tabs)/_layout": TabsLayout,
  "(tabs)/index": () => <Text>Home screen</Text>,
  "(tabs)/wardrobe": blank,
  "(tabs)/outfits": blank,
  "(tabs)/week": () => <Text>Week screen</Text>,
  "(tabs)/settings": blank,
  "item/[id]": () => <Text>Item screen</Text>,
  "item/new": () => <Text>Add item screen</Text>,
  "worn/new": () => <Text>Log wear screen</Text>,
  "shopping/new": ShoppingNew,
  onboarding: OnboardingStandIn,
  welcome: () => <Text>Welcome screen</Text>,
};

async function signedIn(onboarding_completed = true) {
  await startSession({ access_token: "access-1", refresh_token: "refresh-1" });
  globalThis.fetch = jest.fn(
    async () =>
      new Response(
        JSON.stringify({
          id: "u1",
          email: "sam@example.com",
          name: "Sam Lee",
          onboarding_completed,
          is_demo: false,
          created_at: "2026-12-19T10:00:00Z",
          demo_ends_at: null,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
  ) as unknown as typeof globalThis.fetch;
}

beforeEach(async () => {
  jest.clearAllMocks();
  jest.mocked(getSharedPayloads).mockReturnValue([]);
  jest
    .mocked(clearSharedPayloads)
    .mockImplementation(() =>
      jest.mocked(getSharedPayloads).mockReturnValue([]),
    );
  resetSession();
  await refreshStore.clear();
});

test.each([
  [LINK, LINK],
  [`Slim navy chinos\n${LINK}`, LINK],
  ["Look (https://shop.example.com/p/1).", "https://shop.example.com/p/1"],
  ["https://shop.example.com/p_(blue)", "https://shop.example.com/p_(blue)"],
  ["https://a.example/1 https://b.example/2", "https://a.example/1"],
  ["Slim navy chinos, 1499", null],
])("the link in %j", (text, link) => {
  expect(linkIn(text)).toBe(link);
});

test("other addresses that open the app are left alone", () => {
  const path = "wearwise://auth/google?code=abc";
  expect(redirectSystemPath({ path, initial: true })).toBe(path);
  expect(getSharedPayloads).not.toHaveBeenCalled();
});

const EXPO_GO =
  "exp://u.expo.dev/project-1/--/shopping/new?channel-name=expo-go&runtime-version=exposdk%3A58.0.0";

test.each([
  ["a build", `wearwise://shopping/new?link=${encodeURIComponent(LINK)}`],
  ["Expo Go", `${EXPO_GO}&link=${encodeURIComponent(LINK)}`],
  [
    "a link with words around it",
    `${EXPO_GO}&link=${encodeURIComponent(`Slim navy chinos ${LINK}`)}`,
  ],
])("a Shortcut's address opens the link: %s", async (_name, path) => {
  await signedIn();
  expect(redirectSystemPath({ path, initial: true })).toBe("/");
  await renderRouter(routes, { initialUrl: "/" });
  expect(await screen.findByText(`Buying ${LINK}`)).toBeOnTheScreen();
});

test.each([EXPO_GO, `${EXPO_GO}&link=javascript%3Aalert(1)`])(
  "an address without a web link says so: %s",
  async (path) => {
    await signedIn();
    expect(redirectSystemPath({ path, initial: true })).toBe("/");
    await renderRouter(routes, { initialUrl: "/" });
    expect(await screen.findByText("Home screen")).toBeOnTheScreen();
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
  },
);

test("a share that starts the app opens with the link, once", async () => {
  await signedIn();
  const start = share(`Slim navy chinos ${LINK}`, true);
  expect(start).toBe("/");
  const app = await renderRouter(routes, { initialUrl: "/" });

  expect(await screen.findByText(`Buying ${LINK}`)).toBeOnTheScreen();
  expect(clearSharedPayloads).toHaveBeenCalledTimes(1);

  // Back is Home, and it doesn't open again.
  await act(() => router.back());
  expect(await screen.findByText("Home screen")).toBeOnTheScreen();
  expect(app.getPathname()).toBe("/");
});

test("a share while the app is open goes on top of where it was, and so does the next", async () => {
  await signedIn();
  const app = await renderRouter(routes, { initialUrl: "/" });
  expect(await screen.findByText("Home screen")).toBeOnTheScreen();

  let next: string | null = "";
  await act(() => {
    next = share(LINK, false);
  });
  expect(next).toBeNull();
  expect(await screen.findByText(`Buying ${LINK}`)).toBeOnTheScreen();
  expect(app.getPathname()).toBe("/shopping/new");

  await act(() => {
    share("https://b.example/2", false);
  });
  expect(
    await screen.findByText("Buying https://b.example/2"),
  ).toBeOnTheScreen();
});

test("a share waits for signing in and onboarding", async () => {
  share(LINK, true);
  const app = await renderRouter(routes, { initialUrl: "/" });
  expect(await screen.findByText("Welcome screen")).toBeOnTheScreen();
  expect(app.getPathname()).toBe("/welcome");

  screen.unmount();
  await signedIn(false);
  await renderRouter(routes, { initialUrl: "/" });
  await fireEvent.press(await screen.findByText("Onboarding screen"));

  expect(await screen.findByText(`Buying ${LINK}`)).toBeOnTheScreen();
});

test("text with no link says so, and opens nothing", async () => {
  await signedIn();
  const app = await renderRouter(routes, { initialUrl: "/" });
  expect(await screen.findByText("Home screen")).toBeOnTheScreen();

  await act(() => {
    share("Slim navy chinos", false);
  });
  await waitFor(() =>
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining("No link came with that"),
    ),
  );
  expect(app.getPathname()).toBe("/");
});

const choose = (id: string, initial: boolean) =>
  redirectSystemPath({ path: `wearwise://shortcut/${id}`, initial });

test.each([
  ["add-item", "Add item screen"],
  ["log-wear", "Log wear screen"],
  ["today", "Home screen"],
])("the icon's %s shortcut starts the app on its page", async (id, page) => {
  await signedIn();
  expect(choose(id, true)).toBe("/");
  await renderRouter(routes, { initialUrl: "/" });
  expect(await screen.findByText(page)).toBeOnTheScreen();
});

test("the shortcuts work while the app is open, and Today's outfit goes back to Home", async () => {
  await signedIn();
  const app = await renderRouter(routes, { initialUrl: "/week" });
  expect(await screen.findByText("Week screen")).toBeOnTheScreen();

  await act(() => {
    expect(choose("add-item", false)).toBeNull();
  });
  expect(await screen.findByText("Add item screen")).toBeOnTheScreen();

  await act(() => {
    choose("today", false);
  });
  expect(await screen.findByText("Home screen")).toBeOnTheScreen();
  expect(app.getPathname()).toBe("/");
  expect(screen.queryByText("Add item screen")).toBeNull();
});

test("a shortcut this version doesn't know just opens the app", () => {
  expect(choose("something-newer", true)).toBe("/");
  expect(choose("something-newer", false)).toBeNull();
});

const ITEM =
  "https://wearwiseweb.me/wardrobe/0b8f3c1e-7a52-4d0b-9c3e-1f2a3b4c5d6e";

test("a link to the website starts the app on its own page, over Home", async () => {
  await signedIn();
  expect(redirectSystemPath({ path: ITEM, initial: true })).toBe("/");
  await renderRouter(routes, { initialUrl: "/" });
  expect(await screen.findByText("Item screen")).toBeOnTheScreen();
  await act(() => router.back());
  expect(await screen.findByText("Home screen")).toBeOnTheScreen();
});

test("a link to a tab works from a page on top of the tabs", async () => {
  await signedIn();
  const app = await renderRouter(routes, { initialUrl: "/" });
  expect(await screen.findByText("Home screen")).toBeOnTheScreen();
  await act(() => {
    redirectSystemPath({ path: ITEM, initial: false });
  });
  expect(await screen.findByText("Item screen")).toBeOnTheScreen();
  await act(() => {
    expect(
      redirectSystemPath({
        path: "https://wearwiseweb.me/week",
        initial: false,
      }),
    ).toBeNull();
  });
  expect(await screen.findByText("Week screen")).toBeOnTheScreen();
  expect(app.getPathname()).toBe("/week");
});

test("a page the app doesn't have just opens the app", async () => {
  await signedIn();
  const path = "https://wearwiseweb.me/wardrobe/colours";
  expect(redirectSystemPath({ path, initial: true })).toBe("/");
  await renderRouter(routes, { initialUrl: "/" });
  expect(await screen.findByText("Home screen")).toBeOnTheScreen();
});
