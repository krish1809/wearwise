import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { api } from "@/lib/api/client";
import { apiAnswer, renderWithQueries } from "@/lib/test-utils";

import { GOOGLE_ERRORS, GoogleSignIn } from "./google-sign-in";

const nav = vi.hoisted(() => ({
  replace: vi.fn(),
  search: new URLSearchParams(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: nav.replace }),
  useSearchParams: () => nav.search,
}));
const waking = vi.hoisted(() => ({ awake: true }));
vi.mock(import("@/lib/api/waking"), async (importOriginal) => ({
  ...(await importOriginal()),
  waitUntilAwake: () => Promise.resolve(waking.awake),
}));

const assign = vi.fn();

function offering(google: boolean, devLogin = false) {
  vi.spyOn(api, "GET").mockResolvedValue(
    apiAnswer(200, {
      password: true,
      google,
      dev_login: devLogin,
    }) as never,
  );
}

beforeEach(() => {
  nav.search = new URLSearchParams();
  waking.awake = true;
  vi.stubGlobal("location", { ...window.location, assign });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  assign.mockReset();
  nav.replace.mockReset();
});

it("offers Google only when the API says it works", async () => {
  offering(false);
  renderWithQueries(<GoogleSignIn />);

  await waitFor(() =>
    expect(document.querySelector("[data-slot=skeleton]")).toBeNull(),
  );
  expect(screen.queryByRole("button", { name: /Google/ })).toBeNull();
});

it("waits for the server, then goes to Google keeping where the person was headed", async () => {
  nav.search = new URLSearchParams("next=/wardrobe");
  offering(true);
  renderWithQueries(<GoogleSignIn />);

  fireEvent.click(
    await screen.findByRole("button", { name: "Continue with Google" }),
  );

  expect(screen.getByRole("button", { name: "Connecting…" })).toBeDefined();
  await waitFor(() =>
    expect(assign).toHaveBeenCalledWith(
      "/api/v1/auth/google/start?next=%2Fwardrobe",
    ),
  );
});

it("says so when the server can't be reached, and lets the person try again", async () => {
  waking.awake = false;
  offering(true);
  renderWithQueries(<GoogleSignIn />);

  fireEvent.click(
    await screen.findByRole("button", { name: "Continue with Google" }),
  );

  expect(await screen.findByText(/Couldn't reach WearWise/)).toBeDefined();
  expect(assign).not.toHaveBeenCalled();
  expect(
    screen.getByRole("button", { name: "Continue with Google" }),
  ).toBeDefined();
});

it.each(Object.entries(GOOGLE_ERRORS))(
  "explains %s from Google's return",
  async (code, message) => {
    nav.search = new URLSearchParams({ error: code });
    offering(true);
    renderWithQueries(<GoogleSignIn />);

    expect(await screen.findByText(message)).toBeDefined();
  },
);

it("signs in as any address in development, when the API allows it", async () => {
  offering(false, true);
  const post = vi
    .spyOn(api, "POST")
    .mockResolvedValue(apiAnswer(200, { onboarding_completed: true }) as never);
  renderWithQueries(<GoogleSignIn />);

  fireEvent.change(await screen.findByLabelText(/sign in as/), {
    target: { value: "sam@example.com" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

  await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/home"));
  expect(post).toHaveBeenCalledWith("/api/v1/auth/dev-login", {
    body: { email: "sam@example.com" },
  });
});

it("still explains Google's answer when no way in is offered any more", async () => {
  nav.search = new URLSearchParams({ error: "google_unavailable" });
  offering(false);
  renderWithQueries(<GoogleSignIn />);

  expect(
    await screen.findByText(GOOGLE_ERRORS.google_unavailable),
  ).toBeDefined();
});
