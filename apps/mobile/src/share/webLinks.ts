import type { Href } from "expo-router";

import links from "./webLinks.json";

// The website's pages the app has a screen for (webLinks.json, which app.config.ts also reads to
// tell Android which links the app opens). Not in it: pages the app doesn't have, links with a
// token from an email, and /home and /settings, where the website's own Google sign-in ends: an
// app that took those would pull someone out of their browser.
const SITE = /^https:\/\/wearwiseweb\.me(\/[^?#]*)(?:\?([^#]*))?/i;
const ID = "([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})";

/** The app's screen for a link to the website, or null if it isn't one the app opens. */
export function screenFor(address: string): Href | null {
  const [, path, query] = SITE.exec(address) ?? [];
  if (!path) return null;
  for (const { web, app } of links) {
    const match = new RegExp(`^${web.replace(":id", ID)}/?$`, "i").exec(path);
    if (!match) continue;
    // "What goes with this?" is the one page whose link says more than its path.
    const piece =
      web === "/outfits/suggest" && new URLSearchParams(query).get("with");
    if (piece && new RegExp(`^${ID}$`, "i").test(piece))
      return { pathname: "/suggest", params: { with: piece } };
    return app.replace(":id", match[1] ?? "") as Href;
  }
  return null;
}
