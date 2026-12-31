import type { ExpoConfig } from "expo/config";

/** The app's settings, as a build with this environment reads them. */
function configFor(env: Record<string, string>): ExpoConfig {
  const before = process.env;
  process.env = { ...before, STORE: undefined, E2E: undefined, ...env };
  try {
    let config: ExpoConfig | undefined;
    jest.isolateModules(() => {
      config = (
        jest.requireActual("../../app.config") as { default: ExpoConfig }
      ).default;
    });
    return config!;
  } finally {
    process.env = before;
  }
}

const ids = (config: ExpoConfig) => [
  config.android?.package,
  config.ios?.bundleIdentifier,
];

test("only a store build has the permanent ID", () => {
  expect(ids(configFor({ STORE: "1" }))).toEqual([
    "me.wearwiseweb.app",
    "me.wearwiseweb.app",
  ]);
  expect(ids(configFor({}))).toEqual([
    "dev.wearwise.app.dev",
    "dev.wearwise.app.dev",
  ]);
  expect(ids(configFor({ E2E: "1" }))).toEqual([
    "dev.wearwise.app.dev",
    "dev.wearwise.app.dev",
  ]);
});

test("a store build carries the number it was given", () => {
  expect(
    configFor({ STORE: "1", VERSION_CODE: "42" }).android?.versionCode,
  ).toBe(42);
  expect(configFor({}).android?.versionCode).toBe(1);
});

test("the build that allows plain http can't be a store build", () => {
  expect(() => configFor({ STORE: "1", E2E: "1" })).toThrow(/store build/);
});

test("the iPhone app refuses plain http, except to an API on this computer", () => {
  expect(
    configFor({ STORE: "1" }).ios?.infoPlist?.NSAppTransportSecurity,
  ).toEqual({ NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: true });
});

test("only a store build opens the website's links, and only pages the app has", () => {
  expect(configFor({}).android?.intentFilters).toBeUndefined();
  expect(configFor({ E2E: "1" }).android?.intentFilters).toBeUndefined();

  const [filter] = configFor({ STORE: "1" }).android!.intentFilters!;
  expect(filter).toMatchObject({ action: "VIEW", autoVerify: true });
  expect(filter!.data).toEqual(
    expect.arrayContaining([
      { scheme: "https", host: "wearwiseweb.me" },
      { path: "/week" },
      { pathPattern: "/wardrobe/.*-.*" },
    ]),
  );
  const paths = JSON.stringify(filter!.data);
  expect(paths).not.toMatch(/home|settings|password|confirm|admin|colours/);
});
