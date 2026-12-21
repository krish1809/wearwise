import { File } from "expo-file-system";
import type { ImageSource } from "expo-image";
import { useSyncExternalStore } from "react";

import { currentAccessToken, onAccessToken } from "../auth/session";
import { API_URL } from "./config";

/**
 * A photo of the signed-in person's, for `ItemPhoto` and `PhotoTile`. Photos are private, so the
 * request carries the access token; anyone else's photo is a 404 (D65). The cache key leaves
 * the token out, so a renewed token doesn't fetch the photo again.
 */
export function photoSource(
  photoId: string,
  size: "thumb" | "full",
  token: string | null = currentAccessToken(),
): ImageSource {
  return {
    uri: `${API_URL}/api/v1/photos/${encodeURIComponent(photoId)}/${size}`,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    cacheKey: `photo-${photoId}-${size}`,
  };
}

/**
 * `photoSource` for a screen: it renders again when the access token is renewed, so a photo
 * that loads after 15 minutes carries the new token, not the expired one.
 */
export function usePhotoSource(
  photoId: string,
  size: "thumb" | "full",
): ImageSource {
  const token = useSyncExternalStore(onAccessToken, currentAccessToken);
  return photoSource(photoId, size, token);
}

/**
 * A private image the API gives as a path, such as the profile photo's
 * "/api/v1/profile/photo/…/512". The token goes only to WearWise's own API: anything that
 * isn't one of its paths gets no source at all.
 */
export function useApiImage(
  path: string | null | undefined,
): ImageSource | null {
  const token = useSyncExternalStore(onAccessToken, currentAccessToken);
  if (!path || !path.startsWith("/api/v1/")) return null;
  return {
    uri: `${API_URL}${path}`,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    cacheKey: path,
  };
}

/**
 * The body of a photo upload: the prepared JPEG at `uri`, as the form's `file`. It's Expo's
 * `File`, not React Native's `{ uri }`: the phone's `fetch` is Expo's, which refuses those.
 */
export function photoForm(uri: string): FormData {
  const form = new FormData();
  form.append("file", new File(uri) as unknown as Blob);
  return form;
}
