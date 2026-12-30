import { clearSharedPayloads, getSharedPayloads } from "expo-sharing";
import { type Href, useRouter } from "expo-router";
import { useEffect, useSyncExternalStore } from "react";

import { toast } from "../components";

// What the app was opened for (a shared link, an icon shortcut), until someone signed in can be
// shown it.
type Waiting = { href: Href } | "no-link";
let waiting: Waiting | null = null;
const listeners = new Set<() => void>();

function setWaiting(next: Waiting | null) {
  waiting = next;
  listeners.forEach((listener) => listener());
}

export function openWhenReady(href: Href): void {
  setWaiting({ href });
}

/** The first web link in shared text: shops often share a product's name along with its link. */
export function linkIn(text: string): string | null {
  const link = /https?:\/\/[^\s<>"]+/i
    .exec(text)?.[0]
    .replace(/[.,;:!?'’”]+$/, "");
  if (!link) return null;
  // "(https://shop.example/p)", but not "https://shop.example/p_(blue)".
  return link.includes("(") ? link : link.replace(/\)+$/, "");
}

/** Picks up what was just shared. Only the text is read; the page itself is never opened here. */
export function receiveShared(): void {
  try {
    const shared = getSharedPayloads();
    if (shared.length === 0) return;
    // Handled once: opening the app again later mustn't bring it back.
    clearSharedPayloads();
    const link = linkIn(shared.map(({ value }) => value).join("\n"));
    if (link) openWhenReady({ pathname: "/shopping/new", params: { link } });
    else setWaiting("no-link");
  } catch {
    setWaiting("no-link");
  }
}

/** Opens "Should I buy this?" with the web link in an address's `link`; nothing is read yet. */
export function openProductLink(address: string): void {
  const query = new URLSearchParams(address.slice(address.indexOf("?") + 1));
  const link = linkIn(query.get("link") ?? "");
  if (link) openWhenReady({ pathname: "/shopping/new", params: { link } });
  else setWaiting("no-link");
}

/** Opens what the app was opened for. For the tabs, which only the signed-in see. */
export function useOpenWaiting(): void {
  const router = useRouter();
  const next = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => waiting,
  );
  useEffect(() => {
    if (!next) return;
    setWaiting(null);
    if (next === "no-link")
      toast.error(
        "No link came with that. Share a product's page, or paste its link in Shopping.",
      );
    // Home is already there, under everything else.
    else if (next.href === "/") router.dismissTo("/");
    else router.push(next.href);
  }, [next, router]);
}
