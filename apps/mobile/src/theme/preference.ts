import { Storage } from "expo-sqlite/kv-store";

/** Like the website's account menu: follow the phone, or always light, or always dark. */
export type ThemePreference = "system" | "light" | "dark";

const KEY = "theme";

export function readPreference(): ThemePreference {
  const value = Storage.getItemSync(KEY);
  return value === "light" || value === "dark" ? value : "system";
}

export function savePreference(value: ThemePreference): void {
  Storage.setItemSync(KEY, value);
}
