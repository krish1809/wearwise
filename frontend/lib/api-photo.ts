"use client";

import { useState } from "react";

import { refreshSignIn } from "@/lib/api/signed-in";

/**
 * A private photo from the API, for an `<img>`. An image can't see why it failed, so when one
 * does, perhaps because the access token expired while the page was open, the sign-in is
 * refreshed (one refresh shared by every photo and request) and the photo is loaded once more.
 * `waiting` is true meanwhile; `failed` turns true when it still doesn't load.
 */
export function useApiPhoto(src: string | null | undefined) {
  // Each keeps the address it applies to, so a new photo gets its own tries.
  const [waiting, setWaiting] = useState<string | null>(null);
  const [retried, setRetried] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  function onError() {
    if (!src || failed === src || waiting === src) return;
    if (retried === src) {
      setFailed(src);
      return;
    }
    setWaiting(src);
    void refreshSignIn().then((signedIn) => {
      setWaiting(null);
      if (signedIn) setRetried(src);
      else setFailed(src);
    });
  }

  return {
    // A new address, so the browser asks again instead of reusing the failure.
    src:
      src && retried === src
        ? `${src}${src.includes("?") ? "&" : "?"}retry=1`
        : src,
    onError,
    waiting: Boolean(src) && waiting === src,
    failed: Boolean(src) && failed === src,
  };
}
