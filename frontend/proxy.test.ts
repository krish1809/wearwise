import { readdirSync } from "node:fs";
import path from "node:path";

import { NextRequest } from "next/server";
import { expect, it } from "vitest";

import { config, proxy } from "./proxy";

function visit(cookie?: string) {
  const headers = cookie ? { cookie: `${cookie}=x` } : undefined;
  return proxy(
    new NextRequest("http://localhost:3000/wardrobe?view=grid", { headers }),
  );
}

it("sends every logged-in page to log in first when there's no session", () => {
  const sections = ["(app)", "(onboarding)"].flatMap((group) =>
    readdirSync(path.join(__dirname, "app", group), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name),
  );

  expect(sections.length).toBeGreaterThan(0);
  for (const section of sections) {
    expect(config.matcher).toContain(`/${section}/:path*`);
  }
});

it("lets a page load with either access cookie, or the session cookie from before", () => {
  for (const name of [
    "__Host-wearwise_access",
    "wearwise_access",
    "wearwise_session",
  ]) {
    expect(visit(name).headers.get("location")).toBeNull();
  }
});

it("sends a visitor with no sign-in cookie to log in, and back afterwards", () => {
  const location = visit("wearwise_refresh").headers.get("location");

  expect(location).toBe(
    "http://localhost:3000/login?next=%2Fwardrobe%3Fview%3Dgrid",
  );
});
