import type { ImageSource } from "expo-image";

import { currentAccessToken } from "../auth/session";
import { API_URL } from "./config";

/**
 * A photo of the signed-in person's, for `ItemPhoto` and `PhotoTile`. Photos are private, so the
 * request carries the access token; anyone else's photo is a 404 (D65). The address doesn't
 * change, so expo-image can cache it.
 */
export function photoSource(
  photoId: string,
  size: "thumb" | "full",
): ImageSource {
  const token = currentAccessToken();
  return {
    uri: `${API_URL}/api/v1/photos/${encodeURIComponent(photoId)}/${size}`,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    cacheKey: `photo-${photoId}-${size}`,
  };
}
