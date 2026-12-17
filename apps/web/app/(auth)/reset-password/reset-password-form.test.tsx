import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { api } from "@/lib/api/client";
import { apiAnswer, sentBody } from "@/lib/test-utils";

import { ResetPasswordForm } from "./reset-password-form";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

async function setPassword() {
  render(<ResetPasswordForm />);
  return send();
}

async function send() {
  const post = vi.spyOn(api, "POST").mockResolvedValue(apiAnswer(204) as never);
  fireEvent.change(await screen.findByLabelText("New password"), {
    target: { value: "a brand new long password" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Set the password" }));
  await waitFor(() => expect(post).toHaveBeenCalledOnce());
  return sentBody(post);
}

it("reads the token after # and takes it out of the address bar", async () => {
  window.history.replaceState(null, "", "/reset-password#token=from-the-link");

  expect(await setPassword()).toEqual({
    token: "from-the-link",
    password: "a brand new long password",
  });
  expect(window.location.hash).toBe("");
  expect(window.location.pathname).toBe("/reset-password");
  expect(await screen.findByText(/Your new password is set/)).toBeDefined();
});

it("still reads a link sent with ?token, and takes that out too", async () => {
  window.history.replaceState(null, "", "/reset-password?token=an-older-link");

  expect(await setPassword()).toMatchObject({ token: "an-older-link" });
  expect(window.location.search).toBe("");
});

it("reads a new link opened in a tab already on the page", async () => {
  window.history.replaceState(null, "", "/reset-password");
  render(<ResetPasswordForm />);
  expect(
    await screen.findByText(/This link is missing part of it/),
  ).toBeDefined();

  // Only the part after # changes, so the page isn't loaded again.
  window.location.hash = "token=a-newer-link";

  expect(await screen.findByLabelText("New password")).toBeDefined();
  expect(window.location.hash).toBe("");
  expect(await send()).toMatchObject({ token: "a-newer-link" });
});

it("says so when the link has no token", async () => {
  window.history.replaceState(null, "", "/reset-password");
  render(<ResetPasswordForm />);

  expect(
    await screen.findByText(/This link is missing part of it/),
  ).toBeDefined();
  expect(
    screen
      .getByRole("link", { name: "Ask for a new one" })
      .getAttribute("href"),
  ).toBe("/forgot-password");
});
