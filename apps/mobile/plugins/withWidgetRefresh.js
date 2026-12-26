const { withDangerousMod } = require("expo/config-plugins");
const { readdirSync, readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");

// expo-widgets tells Android never to draw a widget again by itself, so after midnight it would
// still show yesterday. Once an hour lets it move on to the new day without opening the app.
// Listed before expo-widgets in app.config.ts: Expo runs these in reverse, and this one changes
// the file that one writes.
const NEVER = 'android:updatePeriodMillis="0"';

module.exports = (config) =>
  withDangerousMod(config, [
    "android",
    (config) => {
      const folder = join(
        config.modRequest.platformProjectRoot,
        "app/src/main/res/xml",
      );
      const widgets = readdirSync(folder)
        .map((name) => join(folder, name))
        .filter((file) => readFileSync(file, "utf8").includes(NEVER));
      if (widgets.length === 0)
        throw new Error("No widget to refresh: has expo-widgets changed?");
      for (const file of widgets)
        writeFileSync(
          file,
          readFileSync(file, "utf8").replace(
            NEVER,
            'android:updatePeriodMillis="3600000"',
          ),
        );
      return config;
    },
  ]);
