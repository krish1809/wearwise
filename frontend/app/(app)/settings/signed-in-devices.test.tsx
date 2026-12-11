import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { Toaster } from "@/components/ui/toast";
import { api } from "@/lib/api/client";
import { apiAnswer, renderWithQueries } from "@/lib/test-utils";

import { SignedInDevices } from "./signed-in-devices";

const nav = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: nav.replace }),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  nav.replace.mockReset();
});

const NOW = new Date().toISOString();
const PHONE = {
  id: "0193b5c4-0000-7000-8000-00000000000a",
  label: "Chrome on Android",
  signed_in_at: NOW,
  last_used_at: NOW,
  current: false,
};
const LAPTOP = {
  id: "0193b5c4-0000-7000-8000-00000000000b",
  label: "Firefox on macOS",
  signed_in_at: NOW,
  last_used_at: NOW,
  current: true,
};

function show(devices = [PHONE, LAPTOP]) {
  const get = vi
    .spyOn(api, "GET")
    .mockResolvedValue(apiAnswer(200, devices) as never);
  renderWithQueries(
    <>
      <SignedInDevices />
      <Toaster />
    </>,
  );
  return get;
}

it("lists each device, marking this one", async () => {
  show();

  const phone = (await screen.findByText("Chrome on Android")).closest("li");
  const laptop = screen.getByText("Firefox on macOS").closest("li");

  expect(within(laptop!).getByText("This device")).toBeDefined();
  expect(within(phone!).queryByText("This device")).toBeNull();
  expect(within(phone!).getByText(/Last used today/)).toBeDefined();
});

it("logs out another device and shows the list again", async () => {
  const get = show();
  const remove = vi
    .spyOn(api, "DELETE")
    .mockResolvedValue(apiAnswer(204) as never);

  fireEvent.click(
    await screen.findByRole("button", {
      name: "Log out Chrome on Android, last used today",
    }),
  );

  expect(
    await screen.findByText("Chrome on Android is logged out."),
  ).toBeDefined();
  expect(remove).toHaveBeenCalledWith("/api/v1/auth/devices/{family_id}", {
    params: { path: { family_id: PHONE.id } },
  });
  await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  expect(nav.replace).not.toHaveBeenCalled();
});

it("says why a device couldn't be logged out", async () => {
  show();
  vi.spyOn(api, "DELETE").mockResolvedValue(
    apiAnswer(404, {
      error: {
        code: "not_found",
        message: "That device isn't signed in to this account.",
      },
    }) as never,
  );

  fireEvent.click(
    await screen.findByRole("button", {
      name: "Log out Chrome on Android, last used today",
    }),
  );

  expect(
    await screen.findByText("That device isn't signed in to this account."),
  ).toBeDefined();
});

it("logs out everywhere only after asking, then goes to log in", async () => {
  show();
  const post = vi.spyOn(api, "POST").mockResolvedValue(apiAnswer(204) as never);

  fireEvent.click(
    await screen.findByRole("button", { name: "Log out everywhere" }),
  );
  const dialog = await screen.findByRole("dialog");
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Log out everywhere" }),
  );

  await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/login"));
  expect(post).toHaveBeenCalledWith("/api/v1/auth/logout-all");
});

it("logging out this device from the list logs this browser out", async () => {
  show();
  vi.spyOn(api, "DELETE").mockResolvedValue(apiAnswer(204) as never);

  fireEvent.click(
    await screen.findByRole("button", { name: "Log out this device" }),
  );

  await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/"));
});
