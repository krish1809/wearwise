import { setUpTests } from "react-native-reanimated";

// Native modules that don't exist under Jest are replaced by their libraries' own test setup.
setUpTests();
jest.mock(
  "react-native-safe-area-context",
  () => jest.requireActual("react-native-safe-area-context/jest/mock").default,
);

// The saved theme choice lives in SQLite on the phone; tests keep it in memory.
jest.mock("expo-sqlite/kv-store", () => {
  const values = new Map<string, string>();
  return {
    Storage: {
      getItemSync: (key: string) => values.get(key) ?? null,
      setItemSync: (key: string, value: string) => values.set(key, value),
    },
  };
});

// Toasts draw with gestures that need the native runtime; tests check that a toast was asked for.
jest.mock("sonner-native", () => ({ toast: jest.fn(), Toaster: () => null }));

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
