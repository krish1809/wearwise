const path = require("node:path");

const lucideCjs = path.dirname(require.resolve("lucide-react-native"));

module.exports = {
  preset: "jest-expo",
  // A suite's first test also compiles its screen, which takes longer than Jest's 5 s when
  // every package's tests run at once (make check, CI).
  testTimeout: 20_000,
  // Reanimated's own resolver: under Jest it loads its plain JavaScript instead of the native parts.
  resolver: require.resolve("react-native-reanimated/jest/resolver"),
  // Lucide's React Native build is .mjs, which Jest doesn't transform; its CommonJS build is the
  // same icons. The app imports each icon on its own, so only the icons it uses are bundled.
  moduleNameMapper: {
    "^lucide-react-native/icons/(.*)$": `${lucideCjs}/icons/$1.js`,
  },
  // FlashList's own setup gives its lists a size, since Jest has no layout.
  setupFilesAfterEnv: [
    "@shopify/flash-list/jestSetup",
    "<rootDir>/jest.setup.ts",
  ],
  // pnpm keeps packages under node_modules/.pnpm, so the preset's list is widened to match.
  transformIgnorePatterns: [
    "node_modules/(?!(?:\\.pnpm/[^/]+/node_modules/)?((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg|sonner-native|standard-navigation|@shopify/flash-list|@wearwise/.*))",
  ],
};
