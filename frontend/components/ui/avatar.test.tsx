import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { Avatar } from "@/components/ui/avatar";

afterEach(cleanup);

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

it("falls back to the initials when the photo fails to load, and tries a new photo", () => {
  const { rerender } = render(
    <Avatar
      name="Asha Rao"
      email="asha@example.com"
      photoUrl="/api/v1/profile/photo/1/128"
      alt="Your profile photo"
    />,
  );
  fireEvent.error(screen.getByRole("img", { name: "Your profile photo" }));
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
