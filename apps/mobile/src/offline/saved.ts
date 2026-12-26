/**
 * What the app shows when WearWise can't be reached: the last answers for the wardrobe, saved
 * outfits, the week and Home, with who was signed in, kept in the app's own storage. It belongs
 * to one person: logging out deletes it. Changes still need a connection.
 */
import { hashKey, type QueryKey } from "@tanstack/react-query";
import type { components } from "@wearwise/api-client";
import { Storage } from "expo-sqlite/kv-store";
import { AppState } from "react-native";

import { APP_VERSION } from "../api/config";
import { queryClient } from "../api/query";
import { onSignedOut } from "../auth/session";
import type { AppConfig } from "../startup/startup";
import { itemsQueryKey, NO_FILTERS } from "../wardrobe/wardrobe";

type User = components["schemas"]["UserOut"];
type SavedQuery = { key: QueryKey; data: unknown; at: number };
type Saved = {
  // Another version's screens may need what these answers don't have.
  version: string;
  user: User;
  config: AppConfig | null;
  queries: Record<string, SavedQuery>;
};

const KEY = "saved";
const SAVE_EVERY_MS = 3_000;

const wholeWardrobe = hashKey([...itemsQueryKey, NO_FILTERS]);
const isObject = (part: unknown) => typeof part === "object" && part !== null;

// How many answers of each kind to keep, newest first. The rest need a connection.
const KEPT: Record<
  string,
  { most: number; when?: (key: QueryKey) => boolean }
> = {
  reference: { most: 1 },
  categories: { most: 1 },
  profile: { most: 1 },
  events: { most: 1 },
  laundry: { most: 1 },
  plan: { most: 2 },
  // Home's figures, not the coverage map's squares.
  insights: { most: 1, when: (key) => key.length === 1 },
  // What was worn on a day, for Home; not the wear log's pages.
  "wear-logs": { most: 1, when: (key) => isObject(key[1]) },
  // The whole wardrobe; not searches, filters, or the pickers' lists.
  items: { most: 1, when: (key) => hashKey(key) === wholeWardrobe },
  item: { most: 50 },
  // Every outfit, and the favourites; not one item's outfits, or remix.
  outfits: {
    most: 2,
    when: (key) =>
      key.length === 2 &&
      isObject(key[1]) &&
      (key[1] as { itemId?: string }).itemId === undefined,
  },
  outfit: { most: 50 },
};

function isKept(key: QueryKey): boolean {
  const rule = KEPT[String(key[0])];
  return rule !== undefined && (rule.when?.(key) ?? true);
}

let saved: Saved | null = null;
let config: AppConfig | null = null;
// The times of the answers put back from the phone: a query updated at another is the API's.
const restored = new Set<number>();
let timer: ReturnType<typeof setTimeout> | null = null;

function read(): Saved | null {
  try {
    const text = Storage.getItemSync(KEY);
    if (!text) return null;
    const found = JSON.parse(text) as Saved;
    return found.version === APP_VERSION ? found : null;
  } catch {
    return null;
  }
}

function write(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!saved) return;
  try {
    Storage.setItemSync(KEY, JSON.stringify(saved));
  } catch {
    // A full phone: the app works as before, only not without a connection.
  }
}

function writeSoon(): void {
  timer ??= setTimeout(write, SAVE_EVERY_MS);
}

/** Delete the saved copy, such as when the person logs out. */
export function forgetSaved(): void {
  saved = null;
  if (timer) clearTimeout(timer);
  timer = null;
  try {
    Storage.removeItemSync(KEY);
  } catch {
    // Tried again when the app next starts signed out.
  }
}

/** Keep the API's settings, for a start without a connection. */
export function rememberConfig(next: AppConfig): void {
  config = next;
  if (!saved) return;
  saved.config = next;
  writeSoon();
}

/** Who is signed in. Nothing is saved until this is known. */
export function rememberUser(user: User): void {
  saved ??= read();
  if (saved?.user.id !== user.id)
    saved = { version: APP_VERSION, user, config, queries: {} };
  saved.user = user;
  saved.config = config ?? saved.config;
  writeSoon();
}

/** Who was signed in when this was saved. */
export function savedUser(): User | null {
  return (saved ?? read())?.user ?? null;
}

/**
 * Puts the saved answers back for the screens to show, and gives the API's settings; null when
 * there's nothing to open the app with. Each screen still asks again as it opens.
 */
export function restoreSaved(): AppConfig | null {
  saved ??= read();
  if (!saved?.config) return null;
  for (const { key, data, at } of Object.values(saved.queries)) {
    if (queryClient.getQueryData(key) !== undefined) continue;
    // An answer nobody looks at is dropped after five minutes, but this one can't be fetched.
    queryClient.setQueryDefaults(key, { gcTime: Infinity });
    queryClient.setQueryData(key, data, { updatedAt: at });
    restored.add(at);
    void queryClient.invalidateQueries({
      queryKey: key,
      exact: true,
      refetchType: "none",
    });
  }
  return saved.config;
}

/**
 * Whether a query still shows the saved copy. Forms wait for the API's answer instead: they'd
 * save old details over changes made elsewhere since.
 */
export function isSavedCopy(query: { dataUpdatedAt: number }): boolean {
  return restored.has(query.dataUpdatedAt);
}

function keep(hash: string, query: SavedQuery): void {
  if (!saved) return;
  saved.queries[hash] = query;
  const kind = query.key[0];
  const same = Object.entries(saved.queries)
    .filter(([, other]) => other.key[0] === kind)
    .sort(([, a], [, b]) => b.at - a.at);
  for (const [old] of same.slice(KEPT[String(kind)].most))
    delete saved.queries[old];
  writeSoon();
}

/** Save answers as they come, and at once when the app goes to the background. */
export function startSaving(): () => void {
  const stops = [
    onSignedOut(forgetSaved),
    queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "success") return;
      const { queryKey, queryHash, state } = event.query;
      if (isKept(queryKey))
        keep(queryHash, {
          key: queryKey,
          data: state.data,
          at: state.dataUpdatedAt,
        });
    }),
  ];
  const app = AppState.addEventListener("change", (state) => {
    if (state !== "active" && timer) write();
  });
  return () => {
    for (const stop of stops) stop();
    app.remove();
  };
}

startSaving();

/** Forget what's in memory, as a restart of the app does. For tests. */
export function restartSaved(): void {
  write();
  saved = null;
  config = null;
  restored.clear();
}
