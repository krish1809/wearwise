import type { Href } from "expo-router";

import {
  openProductLink,
  openWhenReady,
  receiveShared,
} from "../src/share/opening";
import shortcuts from "../src/share/shortcuts.json";

const PRODUCT = /^(wearwise:\/\/|exps?:\/\/[^?#]*\/--\/)shopping\/new\/?\?/;

/**
 * Sees every address that opens the app. Two kinds aren't screens: something shared from
 * another app (wearwise://expo-sharing) and the icon's shortcuts (wearwise://shortcut/...).
 * A third fills in "Should I buy this?" (wearwise://shopping/new?link=..., or in Expo Go
 * exp://.../--/shopping/new?...&link=...), for an iPhone Shortcut.
 * They're kept until the tabs can open them, so signing in or finishing onboarding first
 * doesn't lose them.
 */
export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}): string | null {
  const shortcut = /^wearwise:\/\/shortcut\/([\w-]+)/.exec(path)?.[1];
  if (shortcut) {
    const chosen = shortcuts.find(({ id }) => id === shortcut);
    if (chosen) openWhenReady(chosen.href as Href);
  } else if (/^wearwise:\/\/expo-sharing\b/.test(path)) receiveShared();
  else if (PRODUCT.test(path)) openProductLink(path);
  else return path;
  // An open app stays where it is, and the page opens on top.
  return initial ? "/" : null;
}
