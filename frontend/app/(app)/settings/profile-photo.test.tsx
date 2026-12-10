import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { Toaster } from "@/components/ui/toast";
import { api } from "@/lib/api/client";
import { type User, useCurrentUser } from "@/lib/auth";
import { NOT_A_PHOTO } from "@/lib/photo-upload";
import { apiAnswer, renderWithQueries } from "@/lib/test-utils";

import { ProfilePhoto } from "./profile-photo";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const USER: User = {
  id: "0193b3a5-0000-7000-8000-0000000000aa",
  email: "asha@example.com",
  name: "Asha Rao",
  onboarding_completed: true,
  is_demo: false,
  created_at: "2026-12-01T10:00:00Z",
  demo_ends_at: null,
  photo: null,
};

const PHOTO = {
  id: "0193b3a5-0000-7000-8000-000000000001",
  url: "/api/v1/profile/photo/0193b3a5-0000-7000-8000-000000000001/512",
  thumb_url: "/api/v1/profile/photo/0193b3a5-0000-7000-8000-000000000001/128",
};

/** The card as Settings shows it: fed by the current user, which changes after a save. */
function Card() {
  const { data: user } = useCurrentUser();
  return user ? <ProfilePhoto user={user} /> : null;
}

function show(user: User) {
  vi.spyOn(api, "GET").mockResolvedValue(apiAnswer(200, user) as never);
  renderWithQueries(
    <>
      <Card />
      <Toaster />
    </>,
  );
}

it("offers a demo account a link to make its own account, and no upload", async () => {
  show({ ...USER, is_demo: true, demo_ends_at: "2026-12-02T10:00:00Z" });

  const link = await screen.findByRole("link", { name: "Create an account" });
  expect(link.getAttribute("href")).toBe("/register");
  expect(screen.getByText("AR")).toBeDefined();
  expect(screen.queryByRole("button", { name: "Add photo" })).toBeNull();
  expect(document.querySelector("input[type=file]")).toBeNull();
});

it("says next to the photo when a file isn't a photo", async () => {
  show(USER);
  const add = await screen.findByRole("button", { name: "Add photo" });
  const input = document.querySelector("input[type=file]") as HTMLInputElement;
  expect(input.getAttribute("accept")).toBe("image/*");
  // No capture attribute, so phones offer both the camera and the gallery.
  expect(input.hasAttribute("capture")).toBe(false);

  fireEvent.change(input, {
    target: {
      files: [new File(["hello"], "notes.txt", { type: "text/plain" })],
    },
  });

  const problem = await screen.findByRole("alert");
  expect(problem.textContent).toBe(NOT_A_PHOTO);
  expect(add.getAttribute("aria-describedby")).toBe(problem.id);
  expect(document.activeElement).toBe(add);
});

it("removes the photo after asking, and shows the initials again", async () => {
  show({ ...USER, photo: PHOTO });
  const remove = vi
    .spyOn(api, "DELETE")
    .mockResolvedValue(apiAnswer(204) as never);
  const photo = await screen.findByRole("img", { name: "Your profile photo" });
  expect(photo.getAttribute("src")).toBe(PHOTO.url);

  fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
  expect(
    await screen.findByRole("heading", { name: "Remove your profile photo?" }),
  ).toBeDefined();
  expect(remove).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));

  expect(await screen.findByText("Photo removed")).toBeDefined();
  expect(remove).toHaveBeenCalledWith("/api/v1/profile/photo");
  expect(screen.queryByRole("img", { name: "Your profile photo" })).toBeNull();
  expect(screen.getByText("AR")).toBeDefined();
  const add = screen.getByRole("button", { name: "Add photo" });
  await waitFor(() => expect(document.activeElement).toBe(add));
});

it("can't be dismissed while the photo is being removed", async () => {
  show({ ...USER, photo: PHOTO });
  let answer: (value: unknown) => void = () => {};
  vi.spyOn(api, "DELETE").mockReturnValue(
    new Promise((resolve) => {
      answer = resolve;
    }) as never,
  );
  await screen.findByRole("img", { name: "Your profile photo" });
  fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
  const heading = await screen.findByRole("heading", {
    name: "Remove your profile photo?",
  });

  fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));

  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Cancel" }).hasAttribute("disabled"),
    ).toBe(true),
  );
  expect(
    screen.getByRole("button", { name: "Close" }).hasAttribute("disabled"),
  ).toBe(true);
  fireEvent.keyDown(heading, { key: "Escape" });
  expect(heading.isConnected).toBe(true);

  answer(apiAnswer(204));
  expect(await screen.findByText("Photo removed")).toBeDefined();
  await waitFor(() => expect(heading.isConnected).toBe(false));
  const add = screen.getByRole("button", { name: "Add photo" });
  await waitFor(() => expect(document.activeElement).toBe(add));
});

it("keeps the photo and says why when it can't be removed", async () => {
  show({ ...USER, photo: PHOTO });
  vi.spyOn(api, "DELETE").mockRejectedValue(new TypeError("Failed to fetch"));
  await screen.findByRole("img", { name: "Your profile photo" });

  fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
  await screen.findByRole("heading", { name: "Remove your profile photo?" });
  fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));

  expect((await screen.findByRole("alert")).textContent).toBe(
    "Can't reach WearWise. Check your connection and try again.",
  );
  expect(screen.getByRole("img", { name: "Your profile photo" })).toBeDefined();
});
