import { afterEach, expect, test, vi } from "vitest";

import { GET } from "./route";

vi.mock("next/server", () => ({ connection: async () => {} }));

afterEach(() => vi.unstubAllEnvs());

const KEY = Array(32).fill("AB").join(":");
const OTHER = Array(32).fill("0C").join(":");

test("names the store's app and every key it's signed with", async () => {
  vi.stubEnv("ANDROID_APP_FINGERPRINTS", `${KEY}, ${OTHER.toLowerCase()}`);
  const response = await GET();
  expect(response.headers.get("content-type")).toMatch("application/json");
  expect(await response.json()).toEqual([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: "me.wearwiseweb.app",
        sha256_cert_fingerprints: [KEY, OTHER],
      },
    },
  ]);
});

test.each(["", "not a fingerprint", KEY.slice(3)])(
  "trusts no app without a whole fingerprint: %j",
  async (value) => {
    vi.stubEnv("ANDROID_APP_FINGERPRINTS", value);
    expect((await GET()).status).toBe(404);
  },
);
