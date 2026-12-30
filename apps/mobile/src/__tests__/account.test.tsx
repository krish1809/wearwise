import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { ImageManipulator } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import * as WebBrowser from "expo-web-browser";
import type { ReactElement } from "react";
import { Alert as NativeAlert } from "react-native";

import Settings from "../../app/(tabs)/settings";
import { useApiImage } from "../api/photos";
import { forgetOnSignOut, queryClient } from "../api/query";
import { AuthProvider, type User, useAuth } from "../auth/AuthProvider";
import { refreshStore } from "../auth/refreshStore";
import {
  currentAccessToken,
  resetSession,
  startSession,
} from "../auth/session";
import { toast } from "../components";
import { json, network } from "../test/network";
import { makeProfile, REFERENCE } from "../test/profileData";
import { renderThemed } from "../test/render";

jest.mock("expo-image-picker", () => ({
  launchImageLibraryAsync: jest.fn(),
}));

const mockResize = jest.fn();
const mockCrop = jest.fn();
jest.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg" },
  ImageManipulator: {
    manipulate: jest.fn(() => ({
      crop: mockCrop,
      resize: mockResize,
      renderAsync: async () => ({
        saveAsync: async () => ({
          uri: "file:///square.jpg",
          width: 512,
          height: 512,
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
  photo: null,
};

const METHODS = {
  password: true,
  google: { email: "sam@example.com" },
  add_password_until: null,
  email_confirmed: true,
};

const DEVICES = [
  {
    id: "d1",
    label: "WearWise on Pixel 9",
    signed_in_at: "2026-12-19T10:00:00Z",
    last_used_at: "2026-12-19T10:00:00Z",
    current: true,
  },
  {
    id: "d2",
    label: "Chrome on Windows",
    signed_in_at: "2026-12-01T10:00:00Z",
    last_used_at: "2026-12-10T10:00:00Z",
    current: false,
  },
];

const DIGEST_OFF = {
  on: false,
  waiting_for_confirmation: false,
  weekday: 6,
  email: "sam@example.com",
  confirmed: false,
  preview_only: false,
};

function api(overrides: Parameters<typeof network>[0] = {}, user: User = USER) {
  return network({
    "GET /api/v1/auth/me": () => json(200, user),
    "GET /api/v1/reference": () => json(200, REFERENCE),
    "GET /api/v1/profile": () => json(200, makeProfile()),
    "GET /api/v1/auth/methods": () => json(200, METHODS),
    "GET /api/v1/auth/devices": () => json(200, DEVICES),
    "GET /api/v1/digest-settings": () => json(200, DIGEST_OFF),
    ...overrides,
  });
}

function SignedInOnly({ children }: { children: ReactElement }) {
  const { state } = useAuth();
  return state.status === "signed-in" ? children : null;
}

async function renderSignedIn(
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  }),
) {
  await startSession({ access_token: "access-1", refresh_token: "refresh-1" });
  await renderThemed(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <SignedInOnly>
          <Settings />
        </SignedInOnly>
      </AuthProvider>
    </QueryClientProvider>,
  );
  await screen.findByRole("header", { name: "Settings" });
}

async function openAccount() {
  await fireEvent.press(screen.getByRole("tab", { name: "Account" }));
}

/** Presses a button in the last system confirm. */
async function confirmWith(text: string) {
  const calls = jest.mocked(NativeAlert.alert).mock.calls;
  const buttons = calls[calls.length - 1][2]!;
  await act(async () => {
    buttons.find((b) => b.text === text)!.onPress!();
  });
}

/** The phone has forgotten the sign-in: no token in memory or in secure storage. */
async function expectSignedOut() {
  await waitFor(() =>
    expect(screen.queryByRole("header", { name: "Settings" })).toBeNull(),
  );
  expect(currentAccessToken()).toBeNull();
  expect(await refreshStore.get()).toBeNull();
}

beforeEach(async () => {
  resetSession();
  await refreshStore.clear();
  jest.clearAllMocks();
  jest.spyOn(NativeAlert, "alert");
});

describe("deleting the account", () => {
  test("needs the email typed out, then deletes and forgets the sign-in", async () => {
    const { bodies } = api({
      "POST /api/v1/account/delete": () => new Response(null, { status: 204 }),
    });
    // The app's own cache, emptied when the sign-in ends. resetSession() dropped the
    // listener the app attaches at start, so attach it again.
    forgetOnSignOut();
    // No clean-up timers, as in the other tests' clients: clearing the cache leaves a
    // mutation's timer running, which would keep Jest from exiting.
    const defaults = queryClient.getDefaultOptions();
    queryClient.setDefaultOptions({
      queries: { ...defaults.queries, gcTime: Infinity },
      mutations: { ...defaults.mutations, gcTime: Infinity },
    });
    await renderSignedIn(queryClient);
    await openAccount();
    await screen.findByText("WearWise on Pixel 9 · This device");
    expect(queryClient.getQueryData(["devices"])).toBeDefined();

    await fireEvent.press(
      screen.getByRole("button", { name: "Delete account" }),
    );
    const field = screen.getByLabelText("Type sam@example.com to confirm");
    await fireEvent.changeText(field, "sam@example");
    const confirm = screen.getByRole("button", { name: "Delete account" });
    expect(confirm).toBeDisabled();

    await fireEvent.changeText(field, " Sam@Example.com ");
    expect(confirm).toBeEnabled();
    await fireEvent.press(confirm);

    await expectSignedOut();
    expect(bodies("POST /api/v1/account/delete")).toEqual([
      { confirm_email: " Sam@Example.com " },
    ]);
    expect(toast.success).toHaveBeenCalledWith(
      "Your account has been deleted.",
    );
    // Nothing of the deleted account stays in the phone's cache.
    expect(queryClient.getQueryData(["devices"])).toBeUndefined();
    expect(queryClient.getQueryData(["profile"])).toBeUndefined();
  });

  test("a refusal keeps the account and says why", async () => {
    api({
      "POST /api/v1/account/delete": () =>
        json(422, {
          error: {
            code: "confirmation_mismatch",
            message: "That isn't this account's email address.",
            fields: {
              confirm_email: "That isn't this account's email address.",
            },
          },
        }),
    });
    await renderSignedIn();
    await openAccount();
    await fireEvent.press(
      screen.getByRole("button", { name: "Delete account" }),
    );
    await fireEvent.changeText(
      screen.getByLabelText("Type sam@example.com to confirm"),
      "sam@example.com",
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Delete account" }),
    );

    expect(
      await screen.findByText("That isn't this account's email address."),
    ).toBeOnTheScreen();
    expect(currentAccessToken()).toBe("access-1");
  });
});

describe("where you're logged in", () => {
  test("another device is logged out, and this one stays", async () => {
    const { bodies } = api({
      "DELETE /api/v1/auth/devices/d2": () =>
        new Response(null, { status: 204 }),
    });
    await renderSignedIn();
    await openAccount();

    expect(
      await screen.findByText("WearWise on Pixel 9 · This device"),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", {
        name: /^Log out Chrome on Windows, last used /,
      }),
    );

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Chrome on Windows is logged out.",
      ),
    );
    expect(bodies("DELETE /api/v1/auth/devices/d2")).toHaveLength(1);
    expect(currentAccessToken()).toBe("access-1");
  });

  test("logging out this device signs the phone out", async () => {
    api({
      "DELETE /api/v1/auth/devices/d1": () =>
        new Response(null, { status: 204 }),
    });
    await renderSignedIn();
    await openAccount();

    await fireEvent.press(
      await screen.findByRole("button", { name: "Log out this device" }),
    );
    await expectSignedOut();
  });

  test("Log out is there on every section, without opening Account", async () => {
    api({
      "POST /api/v1/auth/app/logout": () => new Response(null, { status: 204 }),
    });
    await renderSignedIn();

    expect(screen.getByText("Logged in as sam@example.com")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Log out" }));
    await expectSignedOut();
  });

  test("Log out everywhere asks first, then signs the phone out", async () => {
    const { bodies } = api({
      "POST /api/v1/auth/app/logout-all": () =>
        new Response(null, { status: 204 }),
    });
    await renderSignedIn();
    await openAccount();

    await fireEvent.press(
      await screen.findByRole("button", { name: "Log out everywhere" }),
    );
    expect(bodies("POST /api/v1/auth/app/logout-all")).toHaveLength(0);
    await confirmWith("Log out everywhere");

    await expectSignedOut();
    expect(bodies("POST /api/v1/auth/app/logout-all")).toHaveLength(1);
  });
});

describe("when logging out fails", () => {
  const refused = () =>
    json(500, { error: { code: "internal_error", message: "Try again." } });

  async function expectStillSignedIn() {
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Try again."));
    expect(screen.getByRole("header", { name: "Settings" })).toBeOnTheScreen();
    expect(currentAccessToken()).toBe("access-1");
    expect(await refreshStore.get()).toBe("refresh-1");
  }

  test("a refused log out of this device keeps the phone signed in", async () => {
    api({ "DELETE /api/v1/auth/devices/d1": refused });
    await renderSignedIn();
    await openAccount();
    await fireEvent.press(
      await screen.findByRole("button", { name: "Log out this device" }),
    );
    await expectStillSignedIn();
  });

  test("a refused log out everywhere keeps the phone signed in", async () => {
    api({ "POST /api/v1/auth/app/logout-all": refused });
    await renderSignedIn();
    await openAccount();
    await fireEvent.press(
      await screen.findByRole("button", { name: "Log out everywhere" }),
    );
    await confirmWith("Log out everywhere");
    await expectStillSignedIn();
  });

  test("this device already logged out elsewhere just signs the phone out", async () => {
    api({
      "DELETE /api/v1/auth/devices/d1": () =>
        json(404, {
          error: {
            code: "not_found",
            message: "That device isn't signed in to this account.",
          },
        }),
    });
    await renderSignedIn();
    await openAccount();
    await fireEvent.press(
      await screen.findByRole("button", { name: "Log out this device" }),
    );
    await expectSignedOut();
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe("sign-in methods", () => {
  test("Google is disconnected only after the confirm", async () => {
    const { bodies } = api({
      "DELETE /api/v1/auth/google": () => new Response(null, { status: 204 }),
    });
    await renderSignedIn();
    await openAccount();

    await fireEvent.press(
      await screen.findByRole("button", { name: "Disconnect Google" }),
    );
    expect(bodies("DELETE /api/v1/auth/google")).toHaveLength(0);
    await confirmWith("Disconnect");

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Google is disconnected."),
    );
    expect(bodies("DELETE /api/v1/auth/google")).toHaveLength(1);
  });

  test("a password can be added soon after signing in, with the API's checks", async () => {
    let tries = 0;
    const { bodies } = api({
      "GET /api/v1/auth/methods": () =>
        json(200, {
          ...METHODS,
          password: false,
          add_password_until: "2026-12-20T10:10:00Z",
        }),
      "POST /api/v1/auth/password": () => {
        tries += 1;
        return tries === 1
          ? json(422, {
              error: {
                code: "invalid_input",
                message: "Check the highlighted fields.",
                fields: { password: "Use at least 12 characters." },
              },
            })
          : new Response(null, { status: 204 });
      },
    });
    await renderSignedIn();
    await openAccount();

    const field = await screen.findByLabelText("New password");
    await fireEvent.changeText(field, "short");
    await fireEvent.press(
      screen.getByRole("button", { name: "Add a password" }),
    );
    expect(
      await screen.findByText("Use at least 12 characters."),
    ).toBeOnTheScreen();

    await fireEvent.changeText(field, "a much longer password");
    await fireEvent.press(
      screen.getByRole("button", { name: "Add a password" }),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Password added."),
    );
    expect(bodies("POST /api/v1/auth/password")[1]).toEqual({
      password: "a much longer password",
    });
  });

  test("a demo has no sign-in methods and no weekly email", async () => {
    api({}, { ...USER, is_demo: true });
    await renderSignedIn();
    await openAccount();

    expect(
      screen.getByText(
        "A demo account can't get email. Make your own account to turn it on.",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole("header", { name: "Sign-in methods" }),
    ).toBeNull();
  });
});

describe("the weekly email", () => {
  test("a day change that fails goes back to the saved day", async () => {
    api({
      "GET /api/v1/digest-settings": () =>
        json(200, { ...DIGEST_OFF, on: true, confirmed: true }),
      "PATCH /api/v1/digest-settings": () =>
        json(500, { error: { code: "internal_error", message: "Try again." } }),
    });
    await renderSignedIn();
    await openAccount();

    await fireEvent.press(
      await screen.findByRole("button", { name: "Day: Sunday" }),
    );
    await fireEvent.press(screen.getByRole("radio", { name: "Tuesday" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Try again."));
    expect(
      screen.getByRole("button", { name: "Day: Sunday" }),
    ).toBeOnTheScreen();
  });

  test("turning it on sends the confirmation link for the chosen day", async () => {
    const { bodies } = api({
      "POST /api/v1/digest-settings/on": () =>
        json(200, {
          ...DIGEST_OFF,
          waiting_for_confirmation: true,
          weekday: 0,
        }),
    });
    await renderSignedIn();
    await openAccount();

    await fireEvent.press(
      await screen.findByRole("button", { name: /^Day: / }),
    );
    await fireEvent.press(screen.getByRole("radio", { name: "Monday" }));
    await fireEvent.press(screen.getByRole("button", { name: "Turn it on" }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Check your email for the link to turn it on.",
      ),
    );
    expect(bodies("POST /api/v1/digest-settings/on")).toEqual([{ weekday: 0 }]);
    expect(
      await screen.findByRole("button", { name: "Send the link again" }),
    ).toBeOnTheScreen();
  });

  test("when it's on, a new day is saved straight away", async () => {
    const { bodies } = api({
      "GET /api/v1/digest-settings": () =>
        json(200, { ...DIGEST_OFF, on: true, confirmed: true }),
      "PATCH /api/v1/digest-settings": () =>
        json(200, { ...DIGEST_OFF, on: true, confirmed: true, weekday: 2 }),
    });
    await renderSignedIn();
    await openAccount();

    expect(
      await screen.findByText("On: every Sunday morning, to sam@example.com."),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: /^Day: / }));
    await fireEvent.press(screen.getByRole("radio", { name: "Wednesday" }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("It'll come on Wednesdays."),
    );
    expect(bodies("PATCH /api/v1/digest-settings")).toEqual([{ weekday: 2 }]);
  });
});

describe("the profile photo", () => {
  const PHOTO = {
    id: "pp1",
    url: "/api/v1/profile/photo/pp1/512",
    thumb_url: "/api/v1/profile/photo/pp1/128",
  };

  test("a square chosen in the picker is drawn again at 512 px and saved", async () => {
    const append = jest.spyOn(FormData.prototype, "append");
    picker.launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "file:///cropped.heic",
          width: 2400,
          height: 2400,
          fileSize: 1e6,
        },
      ],
    } as unknown as ImagePicker.ImagePickerResult);
    const { fetch } = api({
      "PUT /api/v1/profile/photo": () => json(200, PHOTO),
    });
    await renderSignedIn();

    expect(screen.getByLabelText("No profile photo yet")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Add photo" }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Photo saved"),
    );
    expect(picker.launchImageLibraryAsync).toHaveBeenCalledWith(
      expect.objectContaining({ allowsEditing: true, aspect: [1, 1] }),
    );
    expect(ImageManipulator.manipulate).toHaveBeenCalledWith(
      "file:///cropped.heic",
    );
    expect(mockResize).toHaveBeenCalledWith({ width: 512, height: 512 });
    // Only the redrawn square leaves the phone.
    expect(append.mock.calls[0][1]).toMatchObject({
      uri: "file:///square.jpg",
    });
    const upload = fetch.mock.calls
      .map(([request]) => request as Request)
      .find((request) => request.url.endsWith("/api/v1/profile/photo"))!;
    expect(upload.method).toBe("PUT");
    expect(screen.getByLabelText("Your profile photo")).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Change photo" }),
    ).toBeOnTheScreen();
    append.mockRestore();
  });

  test("a photo the API refuses says why, and keeps the old one", async () => {
    picker.launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [
        { uri: "file:///c.jpg", width: 800, height: 801, fileSize: 1e5 },
      ],
    } as unknown as ImagePicker.ImagePickerResult);
    api({
      "PUT /api/v1/profile/photo": () =>
        json(413, {
          error: {
            code: "too_large",
            message: "Check the highlighted fields.",
            fields: { file: "Photos can be up to 8 MB." },
          },
        }),
    });
    await renderSignedIn();

    await fireEvent.press(screen.getByRole("button", { name: "Add photo" }));

    expect(
      await screen.findByText("Photos can be up to 8 MB."),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("No profile photo yet")).toBeOnTheScreen();
    // A crop a pixel off square is cut to its centre square before resizing.
    expect(mockCrop).toHaveBeenCalledWith({
      originX: 0,
      originY: 0,
      width: 800,
      height: 800,
    });
  });

  test("removing it asks first, then shows the initials", async () => {
    const { bodies } = api(
      {
        "DELETE /api/v1/profile/photo": () =>
          new Response(null, { status: 204 }),
      },
      { ...USER, photo: PHOTO },
    );
    await renderSignedIn();

    await fireEvent.press(
      await screen.findByRole("button", { name: "Remove photo" }),
    );
    expect(bodies("DELETE /api/v1/profile/photo")).toHaveLength(0);
    await confirmWith("Remove photo");

    expect(
      await screen.findByLabelText("No profile photo yet"),
    ).toBeOnTheScreen();
    expect(toast.success).toHaveBeenCalledWith("Photo removed");
  });

  test("the sign-in goes only with WearWise's own image paths", async () => {
    await startSession({ access_token: "access-1", refresh_token: "r" });
    const own = await renderHook(() =>
      useApiImage("/api/v1/profile/photo/pp1/512"),
    );
    expect(own.result.current).toMatchObject({
      uri: expect.stringMatching(/\/api\/v1\/profile\/photo\/pp1\/512$/),
      headers: { Authorization: "Bearer access-1" },
    });
    const other = await renderHook(() =>
      useApiImage("https://elsewhere.example/photo.jpg"),
    );
    expect(other.result.current).toBeNull();
  });
});

afterEach(() => {
  // The app's shared cache, used by one test, starts empty for the next.
  queryClient.clear();
});

test("the account says what's stored, and a page that can't open says so", async () => {
  api();
  jest
    .mocked(WebBrowser.openBrowserAsync)
    .mockRejectedValue(new Error("no browser"));
  const said = jest.spyOn(toast, "error");
  await renderSignedIn();
  await openAccount();

  await fireEvent.press(
    screen.getByRole("button", { name: "What's stored, and who sees it" }),
  );

  await waitFor(() =>
    expect(said).toHaveBeenCalledWith("Couldn't open that page."),
  );
});
