import {
  act,
  fireEvent,
  renderRouter,
  screen,
} from "expo-router/testing-library";
import { Slot, useRouter } from "expo-router";
import { Text } from "react-native";

import { AuthGate } from "../auth/AuthGate";
import { AuthProvider, useAuth } from "../auth/AuthProvider";
import { refreshStore } from "../auth/refreshStore";
import { endSession, resetSession, startSession } from "../auth/session";
import { ThemeProvider } from "../theme";

const USER = {
  id: "u1",
  email: "sam@example.com",
  name: "Sam Lee",
  onboarding_completed: true,
  is_demo: false,
  created_at: "2026-12-19T10:00:00Z",
  demo_ends_at: null,
};

function Layout() {
  return (
    <ThemeProvider initialPreference="light">
      <AuthProvider>
        <AuthGate />
      </AuthProvider>
    </ThemeProvider>
  );
}

function OnboardingStandIn() {
  const { finishedOnboarding } = useAuth();
  const router = useRouter();
  return (
    <Text
      accessibilityRole="button"
      onPress={() => {
        // As the real screen does when onboarding is over.
        finishedOnboarding();
        router.replace("/");
      }}
    >
      Onboarding screen
    </Text>
  );
}

// The real gate and router, with stand-in screens.
const routes = {
  _layout: Layout,
  "(tabs)/_layout": () => <Slot />,
  "(tabs)/index": () => <Text>Signed-in screen</Text>,
  "item/[id]": () => <Text>Item screen</Text>,
  "item/new": () => <Text>Add item screen</Text>,
  "item/several": () => <Text>Add several screen</Text>,
  "item/edit/[id]": () => <Text>Edit item screen</Text>,
  "outfit/[id]": () => <Text>Outfit screen</Text>,
  "outfit/new": () => <Text>New outfit screen</Text>,
  "outfit/edit/[id]": () => <Text>Edit outfit screen</Text>,
  remix: () => <Text>Remix screen</Text>,
  suggest: () => <Text>Suggest screen</Text>,
  "worn/index": () => <Text>Wear log screen</Text>,
  "worn/new": () => <Text>Log wear screen</Text>,
  laundry: () => <Text>Laundry screen</Text>,
  "trips/index": () => <Text>Trips screen</Text>,
  "trips/new": () => <Text>New trip screen</Text>,
  "trips/[id]": () => <Text>Trip screen</Text>,
  "shopping/index": () => <Text>Shopping screen</Text>,
  "shopping/new": () => <Text>New candidate screen</Text>,
  "shopping/[id]": () => <Text>Candidate screen</Text>,
  "shopping/edit/[id]": () => <Text>Edit candidate screen</Text>,
  "shopping/compare": () => <Text>Compare screen</Text>,
  "shopping/plan": () => <Text>Plan screen</Text>,
  "shopping/budget": () => <Text>Budget screen</Text>,
  picks: () => <Text>Picks screen</Text>,
  guide: () => <Text>Guide screen</Text>,
  stylist: () => <Text>Stylist screen</Text>,
  "insights/index": () => <Text>Insights screen</Text>,
  "insights/coverage": () => <Text>Coverage screen</Text>,
  onboarding: OnboardingStandIn,
  welcome: () => <Text>Welcome screen</Text>,
  login: () => <Text>Log-in screen</Text>,
  register: () => <Text>Register screen</Text>,
  "forgot-password": () => <Text>Forgot screen</Text>,
  "auth/google": () => null,
  styleguide: () => <Text>Style guide</Text>,
};

beforeEach(async () => {
  resetSession();
  await refreshStore.clear();
});

test("someone signed out who opens the app lands on the welcome screen", async () => {
  const router = await renderRouter(routes, { initialUrl: "/" });

  expect(await screen.findByText("Welcome screen")).toBeOnTheScreen();
  expect(router.getPathname()).toBe("/welcome");
  expect(screen.queryByText("Signed-in screen")).toBeNull();
});

test("a signed-in person can't open the sign-in screens, and logging out goes back to them", async () => {
  await startSession({ access_token: "access-1", refresh_token: "refresh-1" });
  globalThis.fetch = jest.fn(
    async () =>
      new Response(JSON.stringify(USER), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  ) as unknown as typeof globalThis.fetch;

  const router = await renderRouter(routes, { initialUrl: "/login" });

  expect(await screen.findByText("Signed-in screen")).toBeOnTheScreen();
  expect(router.getPathname()).toBe("/");

  await act(() => endSession());

  expect(await screen.findByText("Welcome screen")).toBeOnTheScreen();
});

test("someone who hasn't finished or skipped onboarding picks it up, and can't open Home", async () => {
  await startSession({ access_token: "access-1", refresh_token: "refresh-1" });
  globalThis.fetch = jest.fn(
    async () =>
      new Response(JSON.stringify({ ...USER, onboarding_completed: false }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  ) as unknown as typeof globalThis.fetch;

  const router = await renderRouter(routes, { initialUrl: "/" });

  expect(await screen.findByText("Onboarding screen")).toBeOnTheScreen();
  expect(router.getPathname()).toBe("/onboarding");
  expect(screen.queryByText("Signed-in screen")).toBeNull();

  // Finished or skipped: on to Home, and onboarding is closed.
  await fireEvent.press(screen.getByText("Onboarding screen"));
  expect(await screen.findByText("Signed-in screen")).toBeOnTheScreen();
  expect(router.getPathname()).toBe("/");
});

test("someone who skipped onboarding can open it again from Home", async () => {
  await startSession({ access_token: "access-1", refresh_token: "refresh-1" });
  globalThis.fetch = jest.fn(
    async () =>
      new Response(JSON.stringify(USER), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  ) as unknown as typeof globalThis.fetch;

  const router = await renderRouter(routes, { initialUrl: "/onboarding" });

  expect(await screen.findByText("Onboarding screen")).toBeOnTheScreen();
  expect(router.getPathname()).toBe("/onboarding");
});

test("someone signed out can't open an item's page", async () => {
  const router = await renderRouter(routes, { initialUrl: "/item/i1" });

  expect(await screen.findByText("Welcome screen")).toBeOnTheScreen();
  expect(router.getPathname()).toBe("/welcome");
  expect(screen.queryByText("Item screen")).toBeNull();
});

test.each([
  "/item/new",
  "/item/several",
  "/item/edit/i1",
  "/suggest",
  "/outfit/o1",
  "/outfit/new",
  "/outfit/edit/o1",
  "/remix",
  "/suggest?with=i1",
  "/worn",
  "/worn/new",
  "/laundry",
  "/trips",
  "/trips/new",
  "/trips/t1",
  "/shopping",
  "/shopping/new",
  "/shopping/c1",
  "/shopping/edit/c1",
  "/shopping/compare",
  "/shopping/plan",
  "/shopping/budget",
  "/picks",
  "/guide",
  "/stylist",
  "/insights",
  "/insights/coverage",
])("someone signed out can't open %s", async (url) => {
  const router = await renderRouter(routes, { initialUrl: url });

  expect(await screen.findByText("Welcome screen")).toBeOnTheScreen();
  expect(router.getPathname()).toBe("/welcome");
});

test.each([
  ["/item/new", "Add item screen"],
  ["/item/several", "Add several screen"],
  ["/outfit/o1", "Outfit screen"],
  ["/outfit/new", "New outfit screen"],
  ["/outfit/edit/o1", "Edit outfit screen"],
  ["/remix", "Remix screen"],
  ["/suggest", "Suggest screen"],
  ["/worn", "Wear log screen"],
  ["/worn/new", "Log wear screen"],
  ["/laundry", "Laundry screen"],
  ["/trips", "Trips screen"],
  ["/trips/new", "New trip screen"],
  ["/trips/t1", "Trip screen"],
  ["/shopping", "Shopping screen"],
  ["/shopping/new", "New candidate screen"],
  ["/shopping/c1", "Candidate screen"],
  ["/shopping/edit/c1", "Edit candidate screen"],
  ["/shopping/compare", "Compare screen"],
  ["/shopping/plan", "Plan screen"],
  ["/shopping/budget", "Budget screen"],
  ["/picks", "Picks screen"],
  ["/guide", "Guide screen"],
  ["/stylist", "Stylist screen"],
  ["/insights", "Insights screen"],
  ["/insights/coverage", "Coverage screen"],
])(
  "someone who hasn't finished onboarding can't open %s yet",
  async (url, closed) => {
    await startSession({
      access_token: "access-1",
      refresh_token: "refresh-1",
    });
    globalThis.fetch = jest.fn(
      async () =>
        new Response(JSON.stringify({ ...USER, onboarding_completed: false }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    ) as unknown as typeof globalThis.fetch;

    const router = await renderRouter(routes, { initialUrl: url });

    expect(await screen.findByText("Onboarding screen")).toBeOnTheScreen();
    expect(router.getPathname()).toBe("/onboarding");
    expect(screen.queryByText(closed)).toBeNull();
  },
);
