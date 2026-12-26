import { receiveShared } from "../src/share/sharedLink";

/**
 * Sees every address that opens the app. Something shared from another app arrives as
 * wearwise://expo-sharing, which isn't a screen: it's kept until the tabs can open it, so
 * signing in or finishing onboarding first doesn't lose it.
 */
export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}): string | null {
  if (!/^wearwise:\/\/expo-sharing\b/.test(path)) return path;
  receiveShared();
  // An open app stays where it is, and the link opens on top.
  return initial ? "/" : null;
}
