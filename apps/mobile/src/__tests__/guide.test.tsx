import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, screen } from "@testing-library/react-native";

import StyleGuide from "../../app/guide";
import { resetSession, startSession } from "../auth/session";
import type { Guide } from "../guide/guide";
import { json, network } from "../test/network";
import { makeProfile, REFERENCE } from "../test/profileData";
import { renderThemed } from "../test/render";
import { candidate, gaps, SHIRT } from "../test/shoppingData";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock("expo-router", () => ({
  useRouter: () => ({ ...mockRouter, canGoBack: () => true }),
}));

const GUIDE = "GET /api/v1/guide";
const [SNEAKERS] = gaps().gaps[0].staples;
const NAVY = { id: "navy", name: "Navy", hex: "#1F2A44" };

// Made up for tests; never shown to anyone.
const FOUND: Guide = {
  fabrics: [
    {
      id: "linen",
      name: "Linen",
      feel: "Light and airy.",
      seasons: ["summer"],
      care: "Wash cool.",
      label: "100% linen",
      watch: "Creases easily.",
    },
    {
      id: "cotton",
      name: "Cotton",
      feel: "Soft.",
      seasons: ["summer", "monsoon", "autumn", "winter"],
      care: "Machine wash.",
      label: "100% cotton",
      watch: "Can shrink.",
    },
  ],
  colour: [
    { id: "contrast", title: "Contrast", text: "Light with dark." },
    { id: "neutrals", title: "Neutrals", text: "They go with most things." },
  ],
  neutrals: [NAVY],
  styles: [
    {
      id: "streetwear",
      name: "Streetwear",
      description: "Loose and relaxed.",
      colors: [NAVY],
      fabrics: [],
      pieces: [{ staple: { ...SNEAKERS, id: "tee" }, owned: null }],
      chosen: false,
    },
    {
      id: "minimal",
      name: "Minimal",
      description: "Few pieces, plain colours.",
      colors: [NAVY],
      fabrics: ["Cotton"],
      pieces: [
        { staple: SNEAKERS, owned: null },
        {
          staple: { ...SNEAKERS, id: "white_shirt", name: "Plain white shirt" },
          owned: SHIRT,
        },
      ],
      chosen: true,
    },
  ],
};

function api(overrides: Parameters<typeof network>[0] = {}) {
  return network({
    "GET /api/v1/reference": () => json(200, REFERENCE),
    "GET /api/v1/profile": () => json(200, makeProfile()),
    "GET /api/v1/brand-notes": () => json(200, []),
    [GUIDE]: () => json(200, FOUND),
    ...overrides,
  });
}

async function renderGuide() {
  await startSession({ access_token: "access-1", refresh_token: "refresh-1" });
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  await renderThemed(
    <QueryClientProvider client={client}>
      <StyleGuide />
    </QueryClientProvider>,
  );
}

const openTab = async (name: string) =>
  fireEvent.press(await screen.findByRole("tab", { name }));

beforeEach(() => {
  resetSession();
  jest.clearAllMocks();
});

test("fabrics say when to wear them and how to care for them", async () => {
  api();
  await renderGuide();

  expect(await screen.findByText("Linen")).toBeOnTheScreen();
  expect(screen.getByRole("tab", { name: "Fabrics" })).toBeSelected();
  expect(screen.getByText("Summer")).toBeOnTheScreen();
  // Good in every season.
  expect(screen.getByText("Any season")).toBeOnTheScreen();
  expect(screen.getByText("Creases easily.")).toBeOnTheScreen();
});

test("your style comes first and open, with what you have and what you could add", async () => {
  const { bodies } = api({
    "POST /api/v1/candidates/from-staple": () =>
      json(201, candidate({ source: "archetype" })),
  });
  await renderGuide();
  await openTab("Styles");

  const names = screen
    .getAllByRole("header")
    .map((header) => header.props.children as string);
  expect(names.indexOf("Minimal")).toBeLessThan(names.indexOf("Streetwear"));
  expect(screen.getByText("Your style")).toBeOnTheScreen();
  expect(
    screen.getByRole("button", { name: "You have 1 of its 2 staples" }),
  ).toBeExpanded();
  expect(
    screen.getByLabelText("Plain white shirt: you have it, White shirt"),
  ).toBeOnTheScreen();

  await fireEvent.press(
    screen.getByRole("button", { name: "Add to list: White sneakers" }),
  );
  expect(
    await screen.findByLabelText("White sneakers: on your list"),
  ).toBeOnTheScreen();
  expect(bodies("POST /api/v1/candidates/from-staple")).toHaveLength(1);

  // The other style's staples stay folded until asked for.
  const other = screen.getByRole("button", {
    name: "You have 0 of its 1 staples",
  });
  expect(other).toBeCollapsed();
  await fireEvent.press(other);
  expect(
    screen.getByRole("button", { name: "Add to list: White sneakers" }),
  ).toBeOnTheScreen();
});

test("colour basics name the neutrals, and brands hold the person's own notes", async () => {
  api();
  await renderGuide();
  await openTab("Colours");
  expect(screen.getByText("They go with most things.")).toBeOnTheScreen();
  expect(screen.getByText("Navy")).toBeOnTheScreen();

  await openTab("Brands");
  expect(
    screen.getByText(/^Your own notes on how each brand/),
  ).toBeOnTheScreen();
  expect(
    await screen.findByRole("button", { name: /Add a brand/ }),
  ).toBeOnTheScreen();
});

test("a guide that can't load can be tried again", async () => {
  let failed = false;
  api({
    [GUIDE]: () => {
      if (failed) return json(200, FOUND);
      failed = true;
      return json(500, {});
    },
  });
  await renderGuide();

  expect(await screen.findByText("Couldn't load the guide")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("Linen")).toBeOnTheScreen();
});
