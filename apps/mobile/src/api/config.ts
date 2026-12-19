import Constants from "expo-constants";
import { Platform } from "react-native";

/**
 * Where the API is: its own address in production (D74). A development build can point at a
 * backend on this computer with EXPO_PUBLIC_API_URL, such as http://192.168.1.20:8000.
 */
export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL || "https://api.wearwiseweb.me"
).replace(/\/+$/, "");

/**
 * The website. Google sign-in starts there (D71), and links the app doesn't handle yet, such as
 * a new password from the emailed link, open there.
 */
export const WEB_URL = (
  process.env.EXPO_PUBLIC_WEB_URL || "https://wearwise-rouge.vercel.app"
).replace(/\/+$/, "");

/** This app's version, from app.config.ts, compared with the API's minimum (D72). */
export const APP_VERSION = Constants.expoConfig?.version ?? "0.0.0";

export const PLATFORM: "android" | "ios" =
  Platform.OS === "ios" ? "ios" : "android";
