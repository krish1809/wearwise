import { readdirSync } from "node:fs";
import path from "node:path";

import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";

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

it("lets a page load with either access cookie", () => {
  for (const name of ["__Host-wearwise_access", "wearwise_access"]) {
    expect(visit(name).headers.get("location")).toBeNull();
  }
});

it("sends a visitor with no sign-in cookie to log in, and back afterwards", () => {
  const location = visit("wearwise_refresh").headers.get("location");

  expect(location).toBe(
    "http://localhost:3000/login?next=%2Fwardrobe%3Fview%3Dgrid",
  );
});

function callApi(headers?: Record<string, string>) {
  return proxy(
    new NextRequest("http://localhost:3000/api/v1/auth/login", { headers }),
  );
}

// What NextResponse.next() hands on as the request's header, on its way to the API.
function forwarded(response: Response, name: string) {
  return response.headers.get(`x-middleware-request-${name}`);
}

afterEach(() => {
  vi.unstubAllEnvs();
});

it("stamps the website's secret on requests to the API, replacing a visitor's", () => {
  vi.stubEnv("WEB_PROXY_SECRET", "the-real-secret");

  const response = callApi({ "x-wearwise-proxy": "made-up" });

  expect(response.headers.get("location")).toBeNull();
  expect(forwarded(response, "x-wearwise-proxy")).toBe("the-real-secret");
});

it("removes a visitor's header while no secret is set", () => {
  vi.stubEnv("WEB_PROXY_SECRET", "");

  const response = callApi({ "x-wearwise-proxy": "made-up" });

  expect(forwarded(response, "x-wearwise-proxy")).toBeNull();
  expect(response.headers.get("x-middleware-override-headers")).not.toContain(
    "x-wearwise-proxy",
  );
});

it("never sends a request to the API off to log in", () => {
  expect(config.matcher).toContain("/api/:path*");
  expect(callApi().headers.get("location")).toBeNull();
  const bare = proxy(new NextRequest("http://localhost:3000/api"));
  expect(bare.headers.get("location")).toBeNull();
});
