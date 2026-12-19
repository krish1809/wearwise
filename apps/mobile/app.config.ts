import type { ExpoConfig } from "expo/config";

// The app's settings for Expo and EAS. Android and iPhone are built from this one codebase.
//
// The app's ID can't change after the first store release, so it's chosen with the domain
// (decision 8, M19). Until then builds use a development ID that's never released.
const APP_ID = "dev.wearwise.app.dev";

const config: ExpoConfig = {
  name: "WearWise",
  slug: "wearwise",
  version: "0.1.0",
  // wearwise://auth/google is where Google sign-in hands the app its one-time code (D71).
  scheme: "wearwise",
  orientation: "portrait",
  icon: "./assets/icon.png",
  // Follows the phone's light or dark setting.
  userInterfaceStyle: "automatic",
  ios: {
    bundleIdentifier: APP_ID,
    // Phones only at first (decision 6).
    supportsTablet: false,
  },
  android: {
    package: APP_ID,
    adaptiveIcon: {
      backgroundColor: "#F7F4EF",
      foregroundImage: "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
    },
  },
  // An over-the-air update only reaches builds whose native code it matches.
  runtimeVersion: { policy: "fingerprint" },
  plugins: [
    "expo-router",
    // The splash screen is the page colour of each theme, so opening the app doesn't flash.
    [
      "expo-splash-screen",
      {
        image: "./assets/splash-icon.png",
        imageWidth: 160,
        backgroundColor: "#F7F4EF",
        dark: { backgroundColor: "#14151B" },
      },
    ],
    // What the phone shows when WearWise first asks. Photos are of clothes, never video.
    [
      "expo-image-picker",
      {
        photosPermission:
          "WearWise opens your photos so you can add a picture of an item to your wardrobe.",
        cameraPermission:
          "WearWise uses the camera so you can photograph an item for your wardrobe.",
        microphonePermission: false,
      },
    ],
  ],
  experiments: { typedRoutes: true },
};

export default config;
