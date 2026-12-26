const {
  AndroidConfig,
  withAndroidManifest,
  withAppDelegate,
  withDangerousMod,
  withInfoPlist,
  withStringsXml,
} = require("expo/config-plugins");
const { mkdirSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");

const SHORTCUTS = require("../src/share/shortcuts.json");

// The menu that opens when someone holds the app's icon. Both phones read a fixed list from the
// built app, so it works before the app is ever opened. Each shortcut opens an address that
// app/+native-intent.ts understands. (JavaScript, as Expo loads a plugin without compiling it.)

const address = ({ id }) => `wearwise://shortcut/${id}`;
const resource = ({ id }) => `shortcut_${id.replaceAll("-", "_")}`;

// iPhone's own symbols, and the same Lucide drawings as the rest of the app for Android.
const ICONS = {
  "add-item": {
    ios: "UIApplicationShortcutIconTypeAdd",
    android: ["M5 12h14", "M12 5v14"],
  },
  today: {
    ios: "UIApplicationShortcutIconTypeDate",
    android: [
      "M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23",
    ],
  },
  "log-wear": {
    ios: "UIApplicationShortcutIconTypeTaskCompleted",
    android: ["M20 6 9 17l-5-5"],
  },
};

const withAndroidMenu = (config) => {
  config = withStringsXml(config, (config) => {
    // Android takes a shortcut's label only from the app's strings.
    config.modResults = AndroidConfig.Strings.setStringItem(
      SHORTCUTS.map((shortcut) => ({
        $: { name: resource(shortcut) },
        _: shortcut.label,
      })),
      config.modResults,
    );
    return config;
  });
  config = withAndroidManifest(config, (config) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(
      config.modResults,
    );
    const name = "android.app.shortcuts";
    activity["meta-data"] = [
      ...(activity["meta-data"] ?? []).filter(
        (item) => item.$["android:name"] !== name,
      ),
      { $: { "android:name": name, "android:resource": "@xml/shortcuts" } },
    ];
    return config;
  });
  return withDangerousMod(config, [
    "android",
    (config) => {
      const app = config.android?.package;
      if (!app) throw new Error("The icon shortcuts need android.package.");
      const res = join(
        config.modRequest.platformProjectRoot,
        "app/src/main/res",
      );
      mkdirSync(join(res, "xml"), { recursive: true });
      mkdirSync(join(res, "drawable"), { recursive: true });
      writeFileSync(join(res, "xml/shortcuts.xml"), shortcutsXml(app));
      for (const shortcut of SHORTCUTS)
        writeFileSync(
          join(res, `drawable/${resource(shortcut)}.xml`),
          iconXml(ICONS[shortcut.id].android),
        );
      return config;
    },
  ]);
};

function shortcutsXml(app) {
  const entries = SHORTCUTS.map(
    (shortcut) => `  <shortcut
    android:shortcutId="${shortcut.id}"
    android:enabled="true"
    android:icon="@drawable/${resource(shortcut)}"
    android:shortcutShortLabel="@string/${resource(shortcut)}">
    <intent
      android:action="android.intent.action.VIEW"
      android:data="${address(shortcut)}"
      android:targetPackage="${app}"
      android:targetClass="${app}.MainActivity" />
  </shortcut>`,
  );
  return `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
${entries.join("\n")}
</shortcuts>
`;
}

/** A line drawing in denim on a paper circle, as Android draws a shortcut's icon. */
function iconXml(paths) {
  const lines = paths.map(
    (path) => `    <path
      android:pathData="${path}"
      android:strokeColor="#2B3F8F"
      android:strokeWidth="2"
      android:strokeLineCap="round"
      android:strokeLineJoin="round" />`,
  );
  return `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
  android:width="48dp"
  android:height="48dp"
  android:viewportWidth="48"
  android:viewportHeight="48">
  <path
    android:fillColor="#F7F4EF"
    android:pathData="M24 2a22 22 0 1 0 0 44a22 22 0 1 0 0-44z" />
  <group android:translateX="12" android:translateY="12">
${lines.join("\n")}
  </group>
</vector>
`;
}

// Expo passes a chosen shortcut to the app delegate; this turns it into a link. The first line
// is for an app that's starting, which asks for its first link later; the second tells one that's
// already running.
const SWIFT = `
  public override func application(
    _ application: UIApplication,
    performActionFor shortcutItem: UIApplicationShortcutItem,
    completionHandler: @escaping (Bool) -> Void
  ) {
    guard let url = URL(string: shortcutItem.type) else {
      return completionHandler(false)
    }
    _ = self.application(application, open: url)
    NotificationCenter.default.post(
      name: Notification.Name("RCTOpenURLNotification"), object: nil,
      userInfo: ["url": url.absoluteString])
    completionHandler(true)
  }
`;

const withIphoneMenu = (config) => {
  config = withInfoPlist(config, (config) => {
    config.modResults.UIApplicationShortcutItems = SHORTCUTS.map(
      (shortcut) => ({
        UIApplicationShortcutItemType: address(shortcut),
        UIApplicationShortcutItemTitle: shortcut.label,
        UIApplicationShortcutItemIconType: ICONS[shortcut.id].ios,
      }),
    );
    return config;
  });
  return withAppDelegate(config, (config) => {
    const { contents } = config.modResults;
    if (contents.includes("performActionFor")) return config;
    const end = "\n}\n\nclass ReactNativeDelegate";
    if (!contents.includes(end))
      throw new Error("The icon shortcuts don't fit this AppDelegate.");
    config.modResults.contents = contents.replace(
      end,
      `\n${SWIFT.trimEnd()}${end}`,
    );
    return config;
  });
};

module.exports = (config) => withIphoneMenu(withAndroidMenu(config));
