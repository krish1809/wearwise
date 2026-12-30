import "react-native-gesture-handler/jestSetup";
import { setUpTests } from "react-native-reanimated";

// Native modules that don't exist under Jest are replaced by their libraries' own test setup.
setUpTests();
jest.mock(
  "react-native-safe-area-context",
  () => jest.requireActual("react-native-safe-area-context/jest/mock").default,
);

// The saved theme choice and the offline copy live in SQLite on the phone; tests keep it in memory.
jest.mock("expo-sqlite/kv-store", () => {
  const values = new Map<string, string>();
  return {
    Storage: {
      getItemSync: (key: string) => values.get(key) ?? null,
      setItemSync: (key: string, value: string) => values.set(key, value),
      removeItemSync: (key: string) => values.delete(key),
    },
  };
});

// Toasts draw with gestures that need the native runtime; tests check that a toast was asked for.
jest.mock("sonner-native", () => ({
  toast: Object.assign(jest.fn(), { success: jest.fn(), error: jest.fn() }),
  Toaster: () => null,
}));

// The refresh token lives in the phone's secure storage; tests keep it in memory.
jest.mock("expo-secure-store", () => {
  const values = new Map<string, string>();
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 6,
    getItemAsync: jest.fn(async (key: string) => values.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      values.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      values.delete(key);
    }),
  };
});

// Hashing and random bytes come from the phone; tests use Node's.
jest.mock("expo-crypto", () => {
  const { createHash, randomBytes } = jest.requireActual("crypto");
  return {
    CryptoDigestAlgorithm: { SHA256: "SHA-256" },
    CryptoEncoding: { BASE64: "base64" },
    getRandomBytes: (count: number) => new Uint8Array(randomBytes(count)),
    digestStringAsync: async (_algorithm: string, text: string) =>
      createHash("sha256").update(text).digest("base64"),
  };
});

// Gestures reach for the native animation runtime as they load; Jest has none.
jest.mock(
  "react-native-gesture-handler/lib/module/handlers/gestures/installUIRuntimeBindings",
  () => ({ installUIRuntimeBindings: () => undefined }),
);

// The phone's vibration; tests check that it was asked for.
jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn(async () => {}) }));

// The phone's model name, as the API lists signed-in devices.
jest.mock("expo-device", () => ({ modelName: "Pixel 9" }));

// The system browser opens for Google sign-in; each test says how it comes back.
jest.mock("expo-web-browser", () => ({
  openAuthSessionAsync: jest.fn(),
  openBrowserAsync: jest.fn(),
}));

// The app's own address scheme comes from its manifest, which Jest doesn't have.
jest.mock("expo-linking", () => ({
  createURL: (path: string) => `wearwise://${path}`,
  parse: (url: string) => ({
    queryParams: Object.fromEntries(new URLSearchParams(url.split("?")[1])),
  }),
}));

// Files are on the phone; a test's file says where it came from. As on the phone, it isn't a Blob.
jest.mock("expo-file-system", () => ({
  File: class {
    uri: string;
    constructor(path: string) {
      this.uri = path;
    }
    get name() {
      return this.uri.split("/").pop();
    }
    type = "image/jpeg";
    async bytes() {
      return new TextEncoder().encode(`bytes of ${this.uri}`);
    }
  },
}));

// Someone signed in is saved for a start without a connection a few seconds later; not after the
// tests are over.
afterAll(() => {
  jest
    .requireActual<typeof import("./src/offline/saved")>("./src/offline/saved")
    .forgetSaved();
});

// The phone keeps the waiting notifications; tests keep them in memory.
jest.mock("expo-notifications", () => {
  const waiting = new Map<string, unknown>();
  return {
    AndroidImportance: { DEFAULT: 3 },
    SchedulableTriggerInputTypes: { DATE: "date", WEEKLY: "weekly" },
    setNotificationHandler: jest.fn(),
    setNotificationChannelAsync: jest.fn(async () => null),
    getPermissionsAsync: jest.fn(async () => ({ granted: true })),
    requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
    getAllScheduledNotificationsAsync: jest.fn(async () => [
      ...waiting.values(),
    ]),
    scheduleNotificationAsync: jest.fn(
      async (request: { identifier: string }) => {
        waiting.set(request.identifier, request);
        return request.identifier;
      },
    ),
    cancelScheduledNotificationAsync: jest.fn(async (id: string) => {
      waiting.delete(id);
    }),
    cancelAllScheduledNotificationsAsync: jest.fn(async () => waiting.clear()),
    dismissAllNotificationsAsync: jest.fn(async () => {}),
    useLastNotificationResponse: jest.fn(() => null),
    clearLastNotificationResponse: jest.fn(),
  };
});
