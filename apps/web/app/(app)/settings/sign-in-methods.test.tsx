import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { api } from "@/lib/api/client";
import { apiAnswer, renderWithQueries } from "@/lib/test-utils";

import { SignInMethods } from "./sign-in-methods";

const nav = vi.hoisted(() => ({ search: new URLSearchParams() }));
vi.mock("next/navigation", () => ({ useSearchParams: () => nav.search }));

function methods(body: object) {
  vi.spyOn(api, "GET").mockResolvedValue(apiAnswer(200, body) as never);
}

const SOON = new Date(Date.now() + 5 * 60_000).toISOString();

beforeEach(() => {
  nav.search = new URLSearchParams();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("lets a Google-only account add a password, and says why it can't disconnect yet", async () => {
  methods({
    password: false,
    google: { email: "sam@gmail.com" },
    add_password_until: SOON,
    email_confirmed: true,
  });
  const post = vi.spyOn(api, "POST").mockResolvedValue(apiAnswer(204) as never);
  renderWithQueries(<SignInMethods />);

  expect(await screen.findByText("sam@gmail.com")).toBeDefined();
  expect(
    screen.getByText("Add a password before you can disconnect Google."),
  ).toBeDefined();
  expect(screen.queryByRole("button", { name: "Disconnect" })).toBeNull();

  fireEvent.change(screen.getByLabelText("New password"), {
    target: { value: "a much longer passphrase" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add a password" }));

  await waitFor(() =>
    expect(post).toHaveBeenCalledWith("/api/v1/auth/password", {
      body: { password: "a much longer passphrase" },
    }),
  );
});

it("asks for a fresh sign-in once the 10 minutes are over", async () => {
  methods({
    password: false,
    google: { email: "sam@gmail.com" },
    add_password_until: null,
    email_confirmed: true,
  });
  renderWithQueries(<SignInMethods />);

  expect(
    await screen.findByText(/Sign in again to add a password/),
  ).toBeDefined();
  expect(screen.queryByLabelText("New password")).toBeNull();
});

it("disconnects Google after asking, when there's a password", async () => {
  methods({
    password: true,
    google: { email: "sam@gmail.com" },
    add_password_until: null,
    email_confirmed: true,
  });
  const remove = vi
    .spyOn(api, "DELETE")
    .mockResolvedValue(apiAnswer(204) as never);
  renderWithQueries(<SignInMethods />);

  fireEvent.click(await screen.findByRole("button", { name: "Disconnect" }));
  expect(await screen.findByText("Disconnect Google?")).toBeDefined();
  const buttons = screen.getAllByRole("button", { name: "Disconnect" });
  fireEvent.click(buttons[buttons.length - 1]);

  await waitFor(() =>
    expect(remove).toHaveBeenCalledWith("/api/v1/auth/google"),
  );
});

it("explains a password removed while linking Google", async () => {
  nav.search = new URLSearchParams("notice=password-removed");
  methods({
    password: false,
    google: { email: "sam@gmail.com" },
    add_password_until: SOON,
    email_confirmed: true,
  });
  renderWithQueries(<SignInMethods />);

  expect(
    await screen.findByText(/Your old password was removed/),
  ).toBeDefined();
});

it("warns an unconfirmed address that connecting Google replaces the password", async () => {
  methods({
    password: true,
    google: null,
    add_password_until: null,
    email_confirmed: false,
  });
  renderWithQueries(<SignInMethods />);

  expect(await screen.findByText(/connecting Google replaces/)).toBeDefined();
});
