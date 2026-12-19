import * as Device from "expo-device";

import { APP_VERSION, PLATFORM } from "../api/config";

/**
 * This phone as the API lists it under signed-in devices ("WearWise 0.1.0 on Pixel 8
 * (Android)"). Only the model name and the app's version: nothing that identifies the person.
 */
export function thisDevice() {
  const fallback = PLATFORM === "ios" ? "iPhone" : "Android phone";
  const model = (Device.modelName ?? "").trim().slice(0, 60) || fallback;
  return { platform: PLATFORM, model, app_version: APP_VERSION };
}
