/**
 * Whether WearWise answered the last time the app asked. The app's fetch says so after every
 * request; the start gate keeps asking while it doesn't answer.
 */
import { useSyncExternalStore } from "react";

let reachable = true;
const listeners = new Set<() => void>();
const reachedListeners = new Set<() => void>();

function set(next: boolean): void {
  if (reachable === next) return;
  reachable = next;
  for (const listener of listeners) listener();
  if (next) for (const listener of reachedListeners) listener();
}

export const noteReached = () => set(true);
export const noteLost = () => set(false);

export function isReachable(): boolean {
  return reachable;
}

/** Hear when WearWise answers again after it didn't. Returns a function that stops it. */
export function onReachedAgain(listener: () => void): () => void {
  reachedListeners.add(listener);
  return () => reachedListeners.delete(listener);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useReachable(): boolean {
  return useSyncExternalStore(subscribe, isReachable);
}
