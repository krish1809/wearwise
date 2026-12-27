/** Which reminders are on, and when. Kept on this phone only, and off until turned on. */
import { Storage } from "expo-sqlite/kv-store";
import { useSyncExternalStore } from "react";

import { type Kind, KINDS, type Setting, type Settings } from "./reminders";

const KEY = "reminders";
const OFF: Settings = {
  outfit: { on: false, time: "08:00" },
  wait: { on: false, time: "18:00" },
  plan: { on: false, time: "18:00" },
};

function read(): Settings {
  try {
    const found = JSON.parse(
      Storage.getItemSync(KEY) ?? "{}",
    ) as Partial<Settings>;
    return { ...OFF, ...found };
  } catch {
    return OFF;
  }
}

let settings: Settings | null = null;
const listeners = new Set<() => void>();

function set(next: Settings): void {
  settings = next;
  listeners.forEach((listener) => listener());
}

export function reminderSettings(): Settings {
  return (settings ??= read());
}

export function changeReminder(kind: Kind, change: Partial<Setting>): void {
  const now = reminderSettings();
  const next = { ...now, [kind]: { ...now[kind], ...change } };
  Storage.setItemSync(KEY, JSON.stringify(next));
  set(next);
}

/** They belong to whoever turned them on. */
export function forgetReminders(): void {
  set(OFF);
  try {
    Storage.removeItemSync(KEY);
  } catch {
    // Off for now either way.
  }
}

export function useReminderSettings(): Settings {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, reminderSettings);
}

export function anyOn(settings: Settings): boolean {
  return KINDS.some((kind) => settings[kind].on);
}
