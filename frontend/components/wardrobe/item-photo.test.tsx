import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { ItemPhoto } from "@/components/wardrobe/item-photo";
import { resetSignIn } from "@/lib/api/signed-in";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  resetSignIn();
});

const PHOTO = {
  id: "0193b5c4-0000-7000-8000-000000000001",
  url: "/api/v1/photos/0193b5c4-0000-7000-8000-000000000001/full",
  thumb_url: "/api/v1/photos/0193b5c4-0000-7000-8000-000000000001/thumb",
  width: 512,
  height: 640,
};

it("loads a photo once more after refreshing the sign-in, and no more than that", async () => {
  const refresh = vi.fn(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", refresh);
  render(<ItemPhoto photo={PHOTO} alt="Blue shirt" hex="#1f3a5f" />);

  fireEvent.error(screen.getByRole("img", { name: "Blue shirt" }));

  const again = await screen.findByRole("img", { name: "Blue shirt" });
  await vi.waitFor(() =>
    expect(again.getAttribute("src")).toBe(`${PHOTO.thumb_url}?retry=1`),
  );
  fireEvent.error(again);
  fireEvent.error(again);
  expect(refresh).toHaveBeenCalledTimes(1);
});

it("leaves a shop's own picture alone", () => {
  const refresh = vi.fn();
  vi.stubGlobal("fetch", refresh);
  render(
    <ItemPhoto
      photo={null}
      imageUrl="https://shop.example/shirt.jpg"
      alt="Blue shirt"
      hex={null}
    />,
  );

  fireEvent.error(screen.getByRole("img", { name: "Blue shirt" }));

  expect(refresh).not.toHaveBeenCalled();
});
