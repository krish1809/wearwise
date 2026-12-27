import type { ExpoConfig } from "expo/config";
import {
  AndroidConfig,
  type ConfigPlugin,
  withAndroidManifest,
} from "expo/config-plugins";

// The app's settings for Expo and EAS. Android and iPhone are built from this one codebase.
//
// The app's ID can't change after the first store release, so it's chosen with the domain
// (decision 8, M19). Until then builds use a development ID that's never released.
const APP_ID = "dev.wearwise.app.dev";

// The end-to-end tests (E2E=1, CI only) build a release app that talks to an API on the
// runner over plain http. Android refuses plain http in release builds, so only that build
// allows it; every other build keeps https only.
const allowPlainHttp: ConfigPlugin = (config) =>
  withAndroidManifest(config, (config) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(
      config.modResults,
    );
    app.$["android:usesCleartextTraffic"] = "true";
    return config;
  });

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
    // The saved copy for a start without a connection stays on this phone, as the sign-in does.
    allowBackup: false,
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
    // WearWise in other apps' share sheets, for a product's link ("Should I buy this?").
    [
      "expo-sharing",
      {
        ios: {
          enabled: true,
          activationRule: { supportsWebUrlWithMaxCount: 1, supportsText: true },
        },
        android: { enabled: true, singleShareMimeTypes: ["text/plain"] },
      },
    ],
    // Reminders the phone shows itself. Nothing is sent from a server, so iPhone builds don't ask
    // for Apple's push service, which needs a paid account.
    [
      "expo-notifications",
      {
        icon: "./assets/android-icon-monochrome.png",
        color: "#2B3F8F",
        enableRemoteNotifications: false,
      },
    ],
    // The menu from holding the app's icon.
    "./plugins/withIconShortcuts",
    // Today's outfit on the home screen. The first has to stay above the second.
    "./plugins/withWidgetRefresh",
    [
      "expo-widgets",
      {
        enableAndroid: true,
        widgets: [
          {
            name: "Today",
            displayName: "Today's outfit",
            description: "What you've planned to wear today.",
            ios: { supportedFamilies: ["systemSmall", "systemMedium"] },
            android: { targetCellWidth: 4, targetCellHeight: 2 },
          },
        ],
      },
    ],
  ],
  experiments: { typedRoutes: true },
};

export default process.env.E2E === "1" ? allowPlainHttp(config) : config;
