import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { Avatar } from "@/components/ui/avatar";
import { resetSignIn } from "@/lib/api/signed-in";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  resetSignIn();
});

/** The refresh answers with `status`. */
function refreshAnswers(status: number) {
  const fetch = vi.fn(async () => new Response(null, { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

it("shows the photo when there is one, and the initials when there isn't", () => {
  const { rerender } = render(
    <Avatar
      name="Asha Rao"
      email="asha@example.com"
      photoUrl="/api/v1/profile/photo/1/128"
      alt="Your profile photo"
    />,
  );
  expect(
    screen.getByRole("img", { name: "Your profile photo" }).getAttribute("src"),
  ).toBe("/api/v1/profile/photo/1/128");
  expect(screen.queryByText("AR")).toBeNull();

  rerender(<Avatar name="Asha Rao" email="asha@example.com" photoUrl={null} />);
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.getByText("AR")).toBeDefined();
});

it("tries once more after refreshing the sign-in, then falls back to the initials, and tries a new photo", async () => {
  const refresh = refreshAnswers(204);
  const { rerender } = render(
    <Avatar
      name="Asha Rao"
      email="asha@example.com"
      photoUrl="/api/v1/profile/photo/1/128"
      alt="Your profile photo"
    />,
  );
  fireEvent.error(screen.getByRole("img", { name: "Your profile photo" }));
  // Perhaps the access token expired while the page was open: refreshed, then asked again.
  const again = await screen.findByRole("img", { name: "Your profile photo" });
  expect(again.getAttribute("src")).toBe("/api/v1/profile/photo/1/128?retry=1");
  expect(refresh).toHaveBeenCalledTimes(1);

  fireEvent.error(again);
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.getByText("AR")).toBeDefined();

  rerender(
    <Avatar
      name="Asha Rao"
      email="asha@example.com"
      photoUrl="/api/v1/profile/photo/2/128"
      alt="Your profile photo"
    />,
  );
  expect(
    screen.getByRole("img", { name: "Your profile photo" }).getAttribute("src"),
  ).toBe("/api/v1/profile/photo/2/128");
});

it("shows the initials when the browser is no longer signed in", async () => {
  refreshAnswers(401);
  render(
    <Avatar
      name="Asha Rao"
      email="asha@example.com"
      photoUrl="/api/v1/profile/photo/1/128"
      alt="Your profile photo"
    />,
  );

  fireEvent.error(screen.getByRole("img", { name: "Your profile photo" }));

  expect(await screen.findByText("AR")).toBeDefined();
  expect(screen.queryByRole("img")).toBeNull();
});
