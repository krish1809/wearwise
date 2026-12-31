import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as ImagePicker from "expo-image-picker";
import type { ReactElement } from "react";

import SeveralScreen from "../../app/item/several";
import { AuthProvider, useAuth } from "../auth/AuthProvider";
import { refreshStore } from "../auth/refreshStore";
import { resetSession, startSession } from "../auth/session";
import { toast } from "../components";
import { json, network } from "../test/network";
import { makeProfile, REFERENCE } from "../test/profileData";
import { renderThemed } from "../test/render";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock("expo-router", () => ({
  useRouter: () => ({ ...mockRouter, canGoBack: () => true }),
}));

jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));

jest.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg" },
  ImageManipulator: {
    manipulate: jest.fn(() => ({
      release: jest.fn(),
      resize: jest.fn(),
      renderAsync: async () => ({
        release: jest.fn(),
        saveAsync: async () => ({ uri: "file:///prepared.jpg" }),
      }),
    })),
  },
}));

const CATEGORIES = [
  { id: "shirt", name: "Shirt", group_id: "tops", sections: ["menswear"] },
  { id: "blouse", name: "Blouse", group_id: "tops", sections: ["womenswear"] },
];

const photo = (id: string, colour = "navy") => ({
  id,
  url: `/api/v1/photos/${id}/full`,
  thumb_url: `/api/v1/photos/${id}/thumb`,
  width: 1500,
  height: 2000,
  dominant_hex: "#1F2A44",
  suggested_color: colour,
});

const refusal = (message: string, fields = {}) =>
  json(422, { error: { code: "refused", message, fields } });

function choosing(count: number) {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
    canceled: false,
    assets: Array.from({ length: count }, (_, i) => ({
      uri: `file:///${i}.heic`,
      width: 3000,
      height: 4000,
    })),
  } as unknown as ImagePicker.ImagePickerResult);
}

/** Uploads answer p1, p2, ... one at a time; `most` is how many ever ran together. */
function api(overrides: Parameters<typeof network>[0] = {}) {
  const seen = { uploads: 0, running: 0, most: 0 };
  const answers = network({
    "GET /api/v1/auth/me": () =>
      json(200, {
        id: "u1",
        email: "sam@example.com",
        name: "Sam Lee",
        onboarding_completed: true,
        is_demo: false,
        created_at: "2026-12-19T10:00:00Z",
        demo_ends_at: null,
      }),
    "GET /api/v1/reference": () => json(200, REFERENCE),
    "GET /api/v1/categories": () => json(200, CATEGORIES),
    "GET /api/v1/profile": () =>
      json(200, makeProfile({ sections: ["menswear"] })),
    "POST /api/v1/photos": async () => {
      seen.running += 1;
      seen.most = Math.max(seen.most, seen.running);
      await new Promise((resolve) => setTimeout(resolve, 1));
      seen.running -= 1;
      seen.uploads += 1;
      return json(201, photo(`p${seen.uploads}`));
    },
    "POST /api/v1/items": () => json(201, { id: "i9", display_name: "Shirt" }),
    ...overrides,
  });
  return { ...answers, seen };
}

function SignedInOnly({ children }: { children: ReactElement }) {
  return useAuth().state.status === "signed-in" ? children : null;
}

async function open(count: number) {
  choosing(count);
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
        <SignedInOnly>
          <SeveralScreen />
        </SignedInOnly>
      </AuthProvider>
    </QueryClientProvider>,
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: "Choose photos" }),
  );
}

const press = (name: string) =>
  fireEvent.press(screen.getByRole("button", { name }));
const uploaded = (count: number) =>
  screen.findByText(new RegExp(`^${count} items? on the list`));

async function choose(n: number, label: string, option: string) {
  await fireEvent.press(
    screen.getByRole("button", {
      name: new RegExp(`^${label} for piece ${n}: `),
    }),
  );
  await fireEvent.press(screen.getByRole("radio", { name: option }));
}

beforeEach(async () => {
  resetSession();
  await refreshStore.clear();
  jest.clearAllMocks();
});

test("photos upload one after another, and each is saved as an item", async () => {
  const { bodies, seen } = api();
  await open(2);
  expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith(
    expect.objectContaining({
      allowsMultipleSelection: true,
      selectionLimit: 20,
    }),
  );
  await uploaded(2);
  expect(seen.most).toBe(1);

  await choose(1, "Category", "Shirt");
  await choose(2, "Category", "Shirt");
  await choose(2, "Main colour", "Orange");
  await press("Add 2 items");

  await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
  expect(toast.success).toHaveBeenCalledWith("2 items added");
  expect(bodies("POST /api/v1/items")).toEqual([
    {
      category_id: "shirt",
      color_primary: "navy",
      color_hex: "#1F2A44",
      photo_id: "p1",
    },
    {
      category_id: "shirt",
      color_primary: "orange",
      color_hex: "#1F2A44",
      photo_id: "p2",
    },
  ]);
});

test("pieces that are ready are added; one without a category stays and says why", async () => {
  const { bodies } = api();
  await open(2);
  await uploaded(2);
  await press("Add items");
  expect(bodies("POST /api/v1/items")).toHaveLength(0);
  expect(screen.getAllByText("Choose what kind of item it is.")).toHaveLength(
    2,
  );

  await choose(2, "Category", "Shirt");
  await press("Add 1 item");
  await uploaded(1);
  expect(bodies("POST /api/v1/items")).toHaveLength(1);
  expect(mockRouter.back).not.toHaveBeenCalled();
});

test("a photo the API no longer has can be uploaded again", async () => {
  let tries = 0;
  const { bodies } = api({
    "POST /api/v1/items": () => {
      tries += 1;
      return tries === 1
        ? refusal("x", { photo_id: "That photo isn't available." })
        : json(201, { id: "i9" });
    },
  });
  await open(1);
  await uploaded(1);
  await choose(1, "Category", "Shirt");
  await press("Add 1 item");
  expect(await screen.findByText(/has to be uploaded again/)).toBeOnTheScreen();
  expect(toast.success).not.toHaveBeenCalled();
  await press("Try piece 1 again");
  await screen.findByText("1 item on the list, 1 ready to add.");
  await press("Add 1 item");
  await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
  expect(bodies("POST /api/v1/items")).toEqual([
    expect.objectContaining({ photo_id: "p1" }),
    expect.objectContaining({ photo_id: "p2" }),
  ]);
});

test("a save whose answer is lost doesn't lead to a second item", async () => {
  let tries = 0;
  api({
    "POST /api/v1/items": () => {
      tries += 1;
      if (tries === 1) throw new TypeError("Network request failed");
      return refusal("x", { photo_id: "That photo isn't available." });
    },
  });
  await open(1);
  await uploaded(1);
  await choose(1, "Category", "Shirt");
  await press("Add 1 item");
  expect(await screen.findByText(/WearWise didn't answer/)).toBeOnTheScreen();
  expect(
    screen.getByRole("button", { name: "Remove background from piece 1" }),
  ).toBeDisabled();
  await press("Add 1 item");
  expect(
    await screen.findByText(/was probably saved already/),
  ).toBeOnTheScreen();
});

test("nothing is added while the phone prepares more photos, and a failure says why", async () => {
  const { bodies } = api();
  await open(1);
  await uploaded(1);
  await choose(1, "Category", "Shirt");
  let fail = (_: Error) => {};
  jest
    .mocked(ImagePicker.launchImageLibraryAsync)
    .mockReturnValue(new Promise((_, reject) => (fail = reject)));
  jest.spyOn(console, "warn").mockImplementation(() => {});
  await press("Choose more photos");
  expect(screen.getByText("Getting your photos ready…")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Add 1 item" })).toBeDisabled();
  await act(async () => fail(new Error("not in iCloud")));
  expect(screen.getByLabelText(/couldn't open one of those/)).toBeOnTheScreen();
  await press("Add 1 item");
  await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
  expect(bodies("POST /api/v1/items")).toHaveLength(1);
});

test("a failed upload can be tried again", async () => {
  let tries = 0;
  api({
    "POST /api/v1/photos": () => {
      tries += 1;
      return tries === 1
        ? refusal("x", { file: "That isn't a photo." })
        : json(201, photo("p1"));
    },
  });
  await open(1);
  expect(await screen.findByText("That isn't a photo.")).toBeOnTheScreen();
  await press("Try piece 1 again");
  expect(
    await screen.findByRole("button", {
      name: "Remove background from piece 1",
    }),
  ).toBeOnTheScreen();
  expect(screen.queryByText("That isn't a photo.")).toBeNull();
});

test("every background is removed at once, and one can go back", async () => {
  const { bodies } = api({
    "POST /api/v1/photos/p1/cutout": () => json(201, photo("c1", "orange")),
    "POST /api/v1/photos/p2/cutout": () => json(201, photo("c2", "orange")),
  });
  await open(2);
  await uploaded(2);
  await press("Remove all backgrounds");
  await waitFor(() =>
    expect(
      screen.getAllByRole("button", { name: /^Use the original for piece/ }),
    ).toHaveLength(2),
  );
  await fireEvent.press(
    screen.getAllByRole("button", { name: /^Use the original for piece/ })[0],
  );
  await choose(1, "Category", "Shirt");
  await choose(2, "Category", "Shirt");
  await press("Add 2 items");
  await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
  expect(bodies("POST /api/v1/items")).toEqual([
    expect.objectContaining({ photo_id: "p1", color_primary: "navy" }),
    expect.objectContaining({ photo_id: "c2", color_primary: "orange" }),
  ]);
});

test("only 20 photos fit, whatever the phone's picker allows", async () => {
  api();
  await open(22);
  expect(await screen.findByText(/2 photos were left out/)).toBeOnTheScreen();
  // Twenty in a row; more than the usual second on a busy computer.
  await screen.findByText(/^20 items on the list/, undefined, {
    timeout: 10_000,
  });
  expect(screen.getAllByText(/^Piece \d+$/)).toHaveLength(20);
}, 15_000);
