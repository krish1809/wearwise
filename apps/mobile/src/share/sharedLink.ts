import { clearSharedPayloads, getSharedPayloads } from "expo-sharing";
import { useRouter } from "expo-router";
import { useEffect, useSyncExternalStore } from "react";

import { toast } from "../components";

// What another app shared, until someone signed in can be shown it.
let waiting: { link: string | null } | null = null;
const listeners = new Set<() => void>();

function setWaiting(next: typeof waiting) {
  waiting = next;
  listeners.forEach((listener) => listener());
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
    setWaiting({ link: linkIn(shared.map(({ value }) => value).join("\n")) });
  } catch {
    setWaiting({ link: null });
  }
}

/** Opens "Should I buy this?" with the shared link. For the tabs, which only the signed-in see. */
export function useOpenSharedLink(): void {
  const router = useRouter();
  const shared = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => waiting,
  );
  useEffect(() => {
    if (!shared) return;
    setWaiting(null);
    if (shared.link)
      router.push({
        pathname: "/shopping/new",
        params: { link: shared.link },
      });
    else
      toast.error(
        "No link came with that. Share a product's page, or paste its link in Shopping.",
      );
  }, [shared, router]);
}
