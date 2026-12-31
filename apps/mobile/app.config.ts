import type { ExpoConfig } from "expo/config";
import {
  AndroidConfig,
  type ConfigPlugin,
  withAndroidManifest,
} from "expo/config-plugins";

import webLinks from "./src/share/webLinks.json";

// The app's settings for Expo and EAS. Android and iPhone are built from this one codebase.
//
// The permanent ID can't change after the first store release (D78), so only store builds
// (STORE=1) have it. Every other build has a development ID that's never released, so the two
// can sit on one phone.
const STORE = process.env.STORE === "1";
const E2E = process.env.E2E === "1";
if (STORE && E2E) {
  throw new Error("A store build can't be an end-to-end build (plain http).");
}
// The project on Expo's servers (not a secret). EXPO_GO=1 publishes an update for Expo Go, which
// opens whatever was made for its own Expo SDK; no other build asks for updates.
const PROJECT_ID = "204c998c-6875-4eb8-9229-c69135eafe11";
const EXPO_GO = process.env.EXPO_GO === "1";
const APP_ID = STORE ? "me.wearwiseweb.app" : "dev.wearwise.app.dev";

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

// Links to the website that open the app, in store builds only: Android checks that the website
// names this app and its key (/.well-known/assetlinks.json), and only the store's app has a key
// nobody else can use. Until the website does, the links open in the browser as before.
const appLinks: NonNullable<ExpoConfig["android"]>["intentFilters"] = [
  {
    action: "VIEW",
    autoVerify: true,
    category: ["BROWSABLE", "DEFAULT"],
    data: [
      { scheme: "https", host: "wearwiseweb.me" },
      // Ids have hyphens and the website's other pages don't, so /wardrobe/colours stays there.
      ...webLinks.map(({ web }) =>
        web.includes(":id")
          ? { pathPattern: web.replace(":id", ".*-.*") }
          : { path: web },
      ),
    ],
  },
];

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
    // Only the phone's own encryption (https, the Keychain), which Apple doesn't ask about.
    config: { usesNonExemptEncryption: false },
    // Expo allows plain http to anywhere. The app needs it only for an API on this computer.
    infoPlist: {
      NSAppTransportSecurity: {
        NSAllowsArbitraryLoads: false,
        NSAllowsLocalNetworking: true,
      },
    },
    // What leaves the phone and is kept, as docs/STORE_LISTING.md explains. The build adds the
    // packages' own reasons; sharing and the widget use storage shared with the app (1C8F.1)
    // and don't say so themselves.
    privacyManifests: {
      NSPrivacyTracking: false,
      NSPrivacyTrackingDomains: [],
      NSPrivacyCollectedDataTypes: [
        "Name",
        "EmailAddress",
        "UserID",
        "CoarseLocation",
        "PurchaseHistory",
        "PhotosorVideos",
        "OtherUserContent",
        "OtherDataTypes",
      ].map((type) => ({
        NSPrivacyCollectedDataType: `NSPrivacyCollectedDataType${type}`,
        NSPrivacyCollectedDataTypeLinked: true,
        NSPrivacyCollectedDataTypeTracking: false,
        NSPrivacyCollectedDataTypePurposes: [
          "NSPrivacyCollectedDataTypePurposeAppFunctionality",
        ],
      })),
      NSPrivacyAccessedAPITypes: [
        {
          NSPrivacyAccessedAPIType: "NSPrivacyAccessedAPICategoryUserDefaults",
          NSPrivacyAccessedAPITypeReasons: ["CA92.1", "1C8F.1"],
        },
      ],
    },
  },
  android: {
    package: APP_ID,
    // Google Play wants a higher number for every file it's given; the store build sets it.
    versionCode: Number(process.env.VERSION_CODE ?? 1),
    // The saved copy for a start without a connection stays on this phone, as the sign-in does.
    allowBackup: false,
    ...(STORE && { intentFilters: appLinks }),
    adaptiveIcon: {
      backgroundColor: "#2B3F8F",
      foregroundImage: "./assets/android-icon-foreground.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
    },
  },
  // An over-the-air update only reaches builds whose native code it matches.
  runtimeVersion: { policy: EXPO_GO ? "sdkVersion" : "fingerprint" },
  ...(EXPO_GO && { updates: { url: `https://u.expo.dev/${PROJECT_ID}` } }),
  extra: { eas: { projectId: PROJECT_ID } },
  plugins: [
    "expo-router",
    // The splash screen is the page colour of each theme, so opening the app doesn't flash.
    [
      "expo-splash-screen",
      {
        image: "./assets/splash-icon.png",
        imageWidth: 160,
        backgroundColor: "#F7F4EF",
        dark: {
          image: "./assets/splash-icon-dark.png",
          backgroundColor: "#14151B",
        },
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
        icon: "./assets/notification-icon.png",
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

export default E2E ? allowPlainHttp(config) : config;
