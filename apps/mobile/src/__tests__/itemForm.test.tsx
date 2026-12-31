import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { ImageManipulator } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import type { ReactElement } from "react";

import { queryClient } from "../api/query";
import EditItemScreen from "../../app/item/edit/[id]";
import NewItemScreen from "../../app/item/new";
import { AuthProvider, type User, useAuth } from "../auth/AuthProvider";
import { refreshStore } from "../auth/refreshStore";
import { resetSession, startSession } from "../auth/session";
import { toast } from "../components";
import { isPastOrToday } from "../lib/dates";
import {
  rememberConfig,
  rememberUser,
  restartSaved,
  restoreSaved,
} from "../offline/saved";
import type { AppConfig } from "../startup/startup";
import { json, network } from "../test/network";
import { makeProfile, REFERENCE } from "../test/profileData";
import { renderThemed } from "../test/render";
import { DATE_ERROR } from "../wardrobe/ItemForm";
import { NO_CAMERA } from "../wardrobe/PhotoPicker";
import { itemQueryKey } from "../wardrobe/wardrobe";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock("expo-router", () => ({
  useRouter: () => ({ ...mockRouter, canGoBack: () => true }),
  useLocalSearchParams: () => ({ id: "i1" }),
}));

jest.mock("expo-image-picker", () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

const mockResize = jest.fn();
jest.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg" },
  ImageManipulator: {
    manipulate: jest.fn(() => ({
      release: jest.fn(),
      resize: mockResize,
      renderAsync: async () => ({
        release: jest.fn(),
        saveAsync: async () => ({
          uri: "file:///prepared.jpg",
          width: 1500,
          height: 2000,
        }),
      }),
    })),
  },
}));

const picker = jest.mocked(ImagePicker);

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
    group_id: "tops",
    slot: "top",
    sections: ["menswear"],
    formality_default: 3,
    formality_min: 2,
    formality_max: 4,
    warmth: 2,
    wears_before_wash: 2,
    custom: false,
  },
  {
    id: "sneakers",
    name: "Sneakers",
    group_id: "footwear",
    slot: "footwear",
    sections: ["menswear", "womenswear"],
    formality_default: 2,
    formality_min: 1,
    formality_max: 3,
    warmth: 1,
    wears_before_wash: null,
    custom: false,
  },
];

const PHOTO = {
  id: "p1",
  url: "/api/v1/photos/p1/full",
  thumb_url: "/api/v1/photos/p1/thumb",
  width: 1500,
  height: 2000,
  dominant_hex: "#1F2A44",
  suggested_color: "navy",
};

function item(overrides = {}) {
  return {
    id: "i1",
    display_name: "Navy shirt",
    name: null,
    category_id: "shirt",
    slot: "top",
    color_primary: "navy",
    color_secondary: null,
    color_hex: null,
    status: "available",
    archived: false,
    photo: null,
    brand: "Uniqlo",
    size_label: "M",
    pattern: "solid",
    fabric: null,
    fit: null,
    formality: 3,
    warmth: 2,
    seasons: [],
    occasion_ids: [],
    style_tags: [],
    price: null,
    purchased_on: null,
    wears_before_wash: 2,
    wears_since_wash: 0,
    wear_count: 0,
    last_worn_on: null,
    notes: null,
    ...overrides,
  };
}

const asset = (overrides = {}) => ({
  uri: "file:///original.heic",
  width: 3000,
  height: 4000,
  fileSize: 4 * 1024 * 1024,
  ...overrides,
});

function api(overrides: Parameters<typeof network>[0] = {}) {
  return network({
    "GET /api/v1/auth/me": () => json(200, USER),
    "GET /api/v1/reference": () => json(200, REFERENCE),
    "GET /api/v1/categories": () => json(200, CATEGORIES),
    "GET /api/v1/profile": () => json(200, makeProfile()),
    "GET /api/v1/ai/status": () =>
      json(200, { available: false, reason: "off" }),
    "GET /api/v1/items/i1": () => json(200, item()),
    "POST /api/v1/photos": () => json(201, PHOTO),
    "POST /api/v1/items": () => json(201, item({ id: "i9" })),
    ...overrides,
  });
}

function SignedInOnly({ children }: { children: ReactElement }) {
  const { state } = useAuth();
  return state.status === "signed-in" ? children : null;
}

async function renderSignedIn(ui: ReactElement, shared?: QueryClient) {
  await startSession({ access_token: "access-1", refresh_token: "refresh-1" });
  const client =
    shared ??
    new QueryClient({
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

const chip = (name: string) => screen.getByRole("togglebutton", { name });

async function choose(label: string, option: string) {
  await fireEvent.press(
    screen.getByRole("button", { name: new RegExp(`^${label}: `) }),
  );
  await fireEvent.press(screen.getByRole("radio", { name: option }));
}

beforeEach(async () => {
  resetSession();
  await refreshStore.clear();
  jest.clearAllMocks();
  picker.launchImageLibraryAsync.mockResolvedValue({
    canceled: false,
    assets: [asset()],
  } as unknown as ImagePicker.ImagePickerResult);
});

test("adding needs a colour and a category, and sends nothing until then", async () => {
  const { bodies } = api();
  await renderSignedIn(<NewItemScreen />);

  await fireEvent.press(
    await screen.findByRole("button", { name: "Add item" }),
  );

  expect(screen.getByText("Check the highlighted fields.")).toBeOnTheScreen();
  expect(screen.getByText("Choose its main colour.")).toBeOnTheScreen();
  expect(bodies("POST /api/v1/items")).toHaveLength(0);
});

test("a chosen photo is shrunk, uploaded, and suggests the colour; then the item is added", async () => {
  const { fetch, bodies } = api();
  await renderSignedIn(<NewItemScreen />);

  await fireEvent.press(
    await screen.findByRole("button", { name: "Choose a photo" }),
  );

  expect(
    await screen.findByText(
      "Suggested from the photo. Change it if it's wrong.",
    ),
  ).toBeOnTheScreen();
  // The longest side to 2000 px, as a JPEG drawn again (no metadata).
  expect(ImageManipulator.manipulate).toHaveBeenCalledWith(
    "file:///original.heic",
  );
  expect(mockResize).toHaveBeenCalledWith({ height: 2000 });
  const upload = fetch.mock.calls
    .map(([request]) => request as Request)
    .find((request) => request.url.endsWith("/api/v1/photos"))!;
  expect(upload.headers.get("content-type")).toMatch(/^multipart\/form-data/);
  expect(chip("Navy")).toHaveProp("accessibilityState", {
    checked: true,
    disabled: false,
  });
  expect(screen.queryByRole("togglebutton", { name: "Orange" })).toBeNull();

  await choose("Category", "Shirt");
  await fireEvent.press(screen.getByRole("button", { name: "Add item" }));

  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith("Navy shirt added"),
  );
  expect(bodies("POST /api/v1/items")[0]).toMatchObject({
    category_id: "shirt",
    color_primary: "navy",
    color_hex: "#1F2A44",
    photo_id: "p1",
    pattern: "solid",
    status: "available",
  });
  expect(mockRouter.replace).toHaveBeenCalledWith({
    pathname: "/item/[id]",
    params: { id: "i9" },
  });
});

test("a small photo isn't enlarged", async () => {
  api();
  picker.launchImageLibraryAsync.mockResolvedValue({
    canceled: false,
    assets: [asset({ width: 1200, height: 900 })],
  } as unknown as ImagePicker.ImagePickerResult);
  await renderSignedIn(<NewItemScreen />);

  await fireEvent.press(
    await screen.findByRole("button", { name: "Choose a photo" }),
  );

  await screen.findByRole("button", { name: "Remove photo" });
  expect(mockResize).not.toHaveBeenCalled();
});

test("a photo over 25 MB is refused before upload", async () => {
  const { bodies } = api();
  picker.launchImageLibraryAsync.mockResolvedValue({
    canceled: false,
    assets: [asset({ fileSize: 30 * 1024 * 1024 })],
  } as unknown as ImagePicker.ImagePickerResult);
  await renderSignedIn(<NewItemScreen />);

  await fireEvent.press(
    await screen.findByRole("button", { name: "Choose a photo" }),
  );

  expect(
    await screen.findByText(
      "That photo is 30.0 MB. Photos can be up to 25 MB.",
    ),
  ).toBeOnTheScreen();
  expect(bodies("POST /api/v1/photos")).toHaveLength(0);
});

test("the API's reason for refusing a photo is shown", async () => {
  api({
    "POST /api/v1/photos": () =>
      json(400, {
        error: {
          code: "validation_error",
          message: "Check the highlighted fields.",
          fields: { file: "That isn't a JPEG, PNG, or WebP photo." },
        },
      }),
  });
  await renderSignedIn(<NewItemScreen />);

  await fireEvent.press(
    await screen.findByRole("button", { name: "Choose a photo" }),
  );

  expect(
    await screen.findByText("That isn't a JPEG, PNG, or WebP photo."),
  ).toBeOnTheScreen();
});

test("without the camera allowed, it says how to allow it and doesn't open", async () => {
  api();
  picker.requestCameraPermissionsAsync.mockResolvedValue({
    granted: false,
  } as ImagePicker.CameraPermissionResponse);
  await renderSignedIn(<NewItemScreen />);

  await fireEvent.press(
    await screen.findByRole("button", { name: "Take a photo" }),
  );

  expect(await screen.findByText(NO_CAMERA)).toBeOnTheScreen();
  expect(picker.launchCameraAsync).not.toHaveBeenCalled();
});

test("cancelling the picker changes nothing", async () => {
  const { bodies } = api();
  picker.launchImageLibraryAsync.mockResolvedValue({
    canceled: true,
    assets: null,
  });
  await renderSignedIn(<NewItemScreen />);

  await fireEvent.press(
    await screen.findByRole("button", { name: "Choose a photo" }),
  );

  expect(bodies("POST /api/v1/photos")).toHaveLength(0);
  expect(screen.queryByRole("alert")).toBeNull();
});

test("Add and start another empties the form and stays", async () => {
  const { bodies } = api();
  await renderSignedIn(<NewItemScreen />);

  await fireEvent.press(
    await screen.findByRole("togglebutton", { name: "Orange" }),
  );
  await choose("Category", "Sneakers");
  await fireEvent.press(
    screen.getByRole("button", { name: "Add and start another" }),
  );

  await waitFor(() => expect(bodies("POST /api/v1/items")).toHaveLength(1));
  expect(mockRouter.replace).not.toHaveBeenCalled();
  expect(chip("Orange")).toHaveProp("accessibilityState", {
    checked: false,
    disabled: false,
  });
  expect(
    screen.getByRole("button", { name: "Category: not chosen" }),
  ).toBeOnTheScreen();
});

test("a date that isn't real, or is in the future, is caught", async () => {
  const { bodies } = api();
  await renderSignedIn(<NewItemScreen />);

  await fireEvent.press(
    await screen.findByRole("togglebutton", { name: "Navy" }),
  );
  await choose("Category", "Shirt");
  await fireEvent.press(screen.getByRole("button", { name: "More details" }));
  await fireEvent.changeText(
    screen.getByLabelText("Bought on (optional)"),
    "2026-02-30",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Add item" }));

  expect(screen.getByText(DATE_ERROR)).toBeOnTheScreen();
  expect(bodies("POST /api/v1/items")).toHaveLength(0);
});

test("the API's field errors show under their fields", async () => {
  api({
    "POST /api/v1/items": () =>
      json(422, {
        error: {
          code: "validation_error",
          message: "Check the highlighted fields.",
          fields: { brand: "Keep it under 100 characters." },
        },
      }),
  });
  await renderSignedIn(<NewItemScreen />);

  await fireEvent.press(
    await screen.findByRole("togglebutton", { name: "Navy" }),
  );
  await choose("Category", "Shirt");
  await fireEvent.press(screen.getByRole("button", { name: "Add item" }));

  expect(
    await screen.findByText("Keep it under 100 characters."),
  ).toBeOnTheScreen();
  // More details opened, so the field with the error can be seen.
  expect(screen.getByLabelText("Brand (optional)")).toBeOnTheScreen();
  expect(toast.success).not.toHaveBeenCalled();
});

test("Fill in from the photo shows only when tagging is on, and fills the fields to check", async () => {
  api({
    "GET /api/v1/ai/status": () => json(200, { available: true, reason: null }),
    "POST /api/v1/photos/p1/tag": () =>
      json(200, {
        fields: { category_id: "shirt", pattern: "stripe", fabric: "linen" },
      }),
  });
  await renderSignedIn(<NewItemScreen />);
  expect(
    screen.queryByRole("button", { name: "Fill in from the photo" }),
  ).toBeNull();

  await fireEvent.press(
    await screen.findByRole("button", { name: "Choose a photo" }),
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: "Fill in from the photo" }),
  );

  await waitFor(() =>
    expect(toast).toHaveBeenCalledWith(
      "Filled in from the photo. Check each detail.",
    ),
  );
  expect(
    screen.getByRole("button", { name: "Category: Shirt" }),
  ).toBeOnTheScreen();
  expect(chip("Stripe")).toHaveProp("accessibilityState", {
    checked: true,
    disabled: false,
  });
  expect(
    screen.getByText("A guess from the photo: check the label."),
  ).toBeOnTheScreen();
});

test("editing starts from the item, and sends only the form's fields", async () => {
  const { bodies } = api({
    "GET /api/v1/items/i1": () => json(200, item({ photo: PHOTO })),
    "PATCH /api/v1/items/i1": () =>
      json(200, item({ brand: "Muji", display_name: "Navy shirt" })),
  });
  await renderSignedIn(<EditItemScreen />);

  expect(
    await screen.findByRole("header", { name: "Edit Navy shirt" }),
  ).toBeOnTheScreen();
  const brand = screen.getByLabelText("Brand (optional)");
  expect(brand).toHaveDisplayValue("Uniqlo");
  await fireEvent.changeText(brand, "Muji");
  await fireEvent.press(screen.getByRole("button", { name: "Save changes" }));

  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith("Changes saved"),
  );
  const sent = bodies("PATCH /api/v1/items/i1")[0] as Record<string, unknown>;
  expect(sent).toMatchObject({ brand: "Muji", category_id: "shirt" });
  // The photo wasn't touched, so it isn't sent.
  expect(sent).not.toHaveProperty("photo_id");
  expect(mockRouter.back).toHaveBeenCalled();
});

test("the edit form waits for the API's details, never opening on the saved copy", async () => {
  let answer: (response: Response) => void = () => {};
  api({
    "GET /api/v1/items/i1": () =>
      new Promise<Response>((resolve) => (answer = resolve)),
  });
  // Seen before, and restored for a start without a connection.
  rememberConfig({} as AppConfig);
  rememberUser(USER);
  queryClient.setQueryData(itemQueryKey("i1"), item({ brand: "Old brand" }));
  restartSaved();
  queryClient.clear();
  restoreSaved();
  expect(queryClient.getQueryData(itemQueryKey("i1"))).toBeDefined();

  await renderSignedIn(<EditItemScreen />, queryClient);
  expect(await screen.findByLabelText("Loading")).toBeOnTheScreen();
  expect(screen.queryByLabelText("Brand (optional)")).toBeNull();

  await act(async () => answer(json(200, item({ brand: "New brand" }))));
  expect(await screen.findByLabelText("Brand (optional)")).toHaveDisplayValue(
    "New brand",
  );
  await screen.unmount();
  queryClient.clear();
});

test("removing an item's photo sends it as removed", async () => {
  const { bodies } = api({
    "GET /api/v1/items/i1": () => json(200, item({ photo: PHOTO })),
    "PATCH /api/v1/items/i1": () => json(200, item()),
  });
  await renderSignedIn(<EditItemScreen />);

  await fireEvent.press(
    await screen.findByRole("button", { name: "Remove photo" }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Save changes" }));

  await waitFor(() =>
    expect(bodies("PATCH /api/v1/items/i1")[0]).toMatchObject({
      photo_id: null,
    }),
  );
});

test("a day must be real and not after today", () => {
  const now = new Date(2026, 11, 20);
  expect(isPastOrToday("2026-12-20", now)).toBe(true);
  expect(isPastOrToday("2024-02-29", now)).toBe(true);
  expect(isPastOrToday("2026-12-21", now)).toBe(false);
  expect(isPastOrToday("2026-02-30", now)).toBe(false);
  expect(isPastOrToday("20-12-2026", now)).toBe(false);
});

test("only the shrunk copy is sent, never the original", async () => {
  const append = jest.spyOn(FormData.prototype, "append");
  api();
  await renderSignedIn(<NewItemScreen />);

  await fireEvent.press(
    await screen.findByRole("button", { name: "Choose a photo" }),
  );
  await screen.findByRole("button", { name: "Remove photo" });

  expect(append).toHaveBeenCalledTimes(1);
  expect(append.mock.calls[0][0]).toBe("file");
  expect(append.mock.calls[0][1]).toMatchObject({
    uri: "file:///prepared.jpg",
  });
  append.mockRestore();
});

test("an upload that finds the sign-in expired is sent again, with its photo", async () => {
  let photoCalls = 0;
  const { fetch } = api({
    "POST /api/v1/photos": () => {
      photoCalls += 1;
      return photoCalls === 1
        ? json(401, { error: { code: "token_expired", message: "Renew" } })
        : json(201, PHOTO);
    },
    "POST /api/v1/auth/app/refresh": () =>
      json(200, {
        access_token: "new-access",
        refresh_token: "new-refresh",
        access_expires_in: 900,
        token_type: "bearer",
      }),
  });
  await renderSignedIn(<NewItemScreen />);

  await fireEvent.press(
    await screen.findByRole("button", { name: "Choose a photo" }),
  );

  expect(
    await screen.findByRole("button", { name: "Remove photo" }),
  ).toBeOnTheScreen();
  const uploads = fetch.mock.calls
    .map(([request]) => request as Request)
    .filter((request) => request.url.endsWith("/api/v1/photos"));
  expect(uploads).toHaveLength(2);
  expect(uploads[1].headers.get("authorization")).toBe("Bearer new-access");
  expect(uploads[1].headers.get("content-type")).toMatch(
    /^multipart\/form-data/,
  );
});

test("a colour picked while the photo uploads isn't replaced by the suggestion", async () => {
  let finish: (response: Response) => void = () => {};
  api({
    "POST /api/v1/photos": () =>
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
  });
  await renderSignedIn(<NewItemScreen />);

  await fireEvent.press(
    await screen.findByRole("button", { name: "Choose a photo" }),
  );
  await screen.findByText("Uploading and checking the colour…");
  await fireEvent.press(screen.getByRole("togglebutton", { name: "Orange" }));
  await act(async () => finish(json(201, PHOTO)));

  await screen.findByRole("button", { name: "Remove photo" });
  expect(chip("Orange")).toHaveProp("accessibilityState", {
    checked: true,
    disabled: false,
  });
  expect(chip("Navy")).toHaveProp("accessibilityState", {
    checked: false,
    disabled: false,
  });
});

test("the background is removed, and the clean photo is the one saved", async () => {
  const { bodies } = api({
    "POST /api/v1/photos/p1/cutout": () => json(201, { ...PHOTO, id: "p2" }),
  });
  await renderSignedIn(<NewItemScreen />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "Choose a photo" }),
  );

  await fireEvent.press(
    await screen.findByRole("button", { name: "Remove background" }),
  );

  expect(
    await screen.findByRole("button", { name: "Use the original" }),
  ).toBeOnTheScreen();
  await choose("Category", "Shirt");
  await fireEvent.press(screen.getByRole("button", { name: "Add item" }));
  await waitFor(() =>
    expect(bodies("POST /api/v1/items")[0]).toMatchObject({ photo_id: "p2" }),
  );
});

test("going back to an item's own photo sends no change of photo", async () => {
  const { bodies } = api({
    "GET /api/v1/items/i1": () => json(200, item({ photo: PHOTO })),
    "POST /api/v1/photos/p1/cutout": () =>
      json(201, { ...PHOTO, id: "p2", dominant_hex: "#C0FFEE" }),
    "PATCH /api/v1/items/i1": () => json(200, item({ photo: PHOTO })),
  });
  await renderSignedIn(<EditItemScreen />);

  await fireEvent.press(
    await screen.findByRole("button", { name: "Remove background" }),
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: "Use the original" }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Save changes" }));

  await waitFor(() => expect(bodies("PATCH /api/v1/items/i1")).toHaveLength(1));
  const sent = bodies("PATCH /api/v1/items/i1")[0] as { color_hex: string };
  expect(sent).not.toHaveProperty("photo_id");
  expect(sent.color_hex).toBe(item().color_hex);
});

test("nothing is saved while the background is being removed", async () => {
  let finish: (response: Response) => void = () => {};
  api({
    "POST /api/v1/photos/p1/cutout": () =>
      new Promise<Response>((resolve) => (finish = resolve)),
  });
  await renderSignedIn(<NewItemScreen />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "Choose a photo" }),
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: "Remove background" }),
  );

  for (const name of ["Add item", "Add and start another"])
    expect(screen.getByRole("button", { name })).toBeDisabled();
  finish(json(201, { ...PHOTO, id: "p2" }));
  await screen.findByRole("button", { name: "Use the original" });
  expect(screen.getByRole("button", { name: "Add item" })).toBeEnabled();
});

test("when no piece is found, the photo stays and the reason is shown", async () => {
  api({
    "POST /api/v1/photos/p1/cutout": () =>
      json(422, {
        error: {
          code: "nothing_found",
          message: "Couldn't tell the piece from its background.",
        },
      }),
  });
  await renderSignedIn(<NewItemScreen />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "Choose a photo" }),
  );

  await fireEvent.press(
    await screen.findByRole("button", { name: "Remove background" }),
  );

  expect(
    await screen.findByText("Couldn't tell the piece from its background."),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole("button", { name: "Remove background" }),
  ).toBeOnTheScreen();
});
