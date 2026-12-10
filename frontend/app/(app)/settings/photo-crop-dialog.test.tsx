import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { Toaster } from "@/components/ui/toast";
import { api } from "@/lib/api/client";
import { NETWORK_ERROR } from "@/lib/api/errors";
import { apiAnswer, renderWithQueries, sentBody } from "@/lib/test-utils";

import { PhotoCropDialog } from "./photo-crop-dialog";

// jsdom has no layout, pointer capture, or canvas drawing; these stand in for the browser's.
// The frame is 300 px wide, so at zoom 1 on a 400 × 300 photo one screen pixel is one photo
// pixel.
Element.prototype.setPointerCapture = () => {};
let drawn: unknown[][] = [];

beforeEach(() => {
  drawn = [];
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 300, 300),
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage: (...args: unknown[]) => drawn.push(args),
  } as never);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(
    (done: BlobCallback) => done(new Blob(["jpeg"], { type: "image/jpeg" })),
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The dialog with a 400 × 300 photo loaded, centred at zoom 1: x 200, y 150, side 300. */
function openWithPhoto() {
  const onClose = vi.fn();
  renderWithQueries(
    <>
      <PhotoCropDialog
        open
        src="blob:photo"
        onClose={onClose}
        returnFocusTo={createRef<HTMLElement>()}
      />
      <Toaster />
    </>,
  );
  const frame = screen.getByRole("group", { name: "Photo to crop" });
  const img = frame.querySelector("img") as HTMLImageElement;
  Object.defineProperty(img, "naturalWidth", { value: 400 });
  Object.defineProperty(img, "naturalHeight", { value: 300 });
  fireEvent.load(img);
  return { frame, img, onClose };
}

/** Where the photo sits in the frame, in percent of the frame. */
function shown(img: HTMLImageElement) {
  return {
    left: parseFloat(img.style.left),
    top: parseFloat(img.style.top),
    width: parseFloat(img.style.width),
  };
}

function zoom(): string | null {
  return screen
    .getByRole("slider", { name: "Zoom" })
    .getAttribute("aria-valuenow");
}

const SAVED = {
  id: "0193b3a5-0000-7000-8000-000000000001",
  url: "/api/v1/profile/photo/0193b3a5-0000-7000-8000-000000000001/512",
  thumb_url: "/api/v1/profile/photo/0193b3a5-0000-7000-8000-000000000001/128",
};

it("starts on the largest centred square", () => {
  const { img } = openWithPhoto();
  // The photo is 4/3 of the frame wide, shifted left by a sixth of the frame.
  expect(shown(img).width).toBeCloseTo(133.333, 2);
  expect(shown(img).left).toBeCloseTo(-16.667, 2);
  expect(shown(img).top).toBeCloseTo(0, 5);
  expect(zoom()).toBe("1");
});

it("moves with the arrow keys and zooms with plus and minus, never past the photo's edges", () => {
  const { frame, img } = openWithPhoto();

  // The photo moves right, by 5% of what's visible: 15 photo pixels.
  fireEvent.keyDown(frame, { key: "ArrowRight" });
  expect(shown(img).left).toBeCloseTo(-11.667, 2);
  // It stops when its left edge reaches the frame's.
  for (let press = 0; press < 10; press += 1) {
    fireEvent.keyDown(frame, { key: "ArrowRight" });
  }
  expect(shown(img).left).toBeCloseTo(0, 5);
  // At zoom 1 it already fills the frame from top to bottom.
  fireEvent.keyDown(frame, { key: "ArrowDown" });
  expect(shown(img).top).toBeCloseTo(0, 5);

  fireEvent.keyDown(frame, { key: "+" });
  expect(zoom()).toBe("1.25");
  fireEvent.keyDown(frame, { key: "=" });
  expect(zoom()).toBe("1.5");
  // Zoomed in, there's room to move down now.
  fireEvent.keyDown(frame, { key: "ArrowDown" });
  expect(shown(img).top).toBeGreaterThan(-25);
  fireEvent.keyDown(frame, { key: "-" });
  fireEvent.keyDown(frame, { key: "-" });
  fireEvent.keyDown(frame, { key: "-" });
  expect(zoom()).toBe("1");
});

it("drags with one finger and zooms with a two-finger pinch", () => {
  const { frame, img } = openWithPhoto();

  // 20 px to the left on screen is 20 photo pixels at zoom 1: the centre goes from 200 to 220.
  fireEvent.pointerDown(frame, {
    pointerId: 1,
    button: 0,
    clientX: 100,
    clientY: 100,
  });
  fireEvent.pointerMove(frame, { pointerId: 1, clientX: 80, clientY: 100 });
  expect(shown(img).left).toBeCloseTo(-23.333, 2);
  fireEvent.pointerUp(frame, { pointerId: 1 });
  // A pointer that isn't pressed doesn't move anything.
  fireEvent.pointerMove(frame, { pointerId: 1, clientX: 0, clientY: 100 });
  expect(shown(img).left).toBeCloseTo(-23.333, 2);

  // Two fingers 100 px apart move to 200 px apart: twice the zoom.
  fireEvent.pointerDown(frame, {
    pointerId: 1,
    button: 0,
    clientX: 100,
    clientY: 150,
  });
  fireEvent.pointerDown(frame, {
    pointerId: 2,
    button: 0,
    clientX: 200,
    clientY: 150,
  });
  fireEvent.pointerMove(frame, { pointerId: 2, clientX: 300, clientY: 150 });
  expect(zoom()).toBe("2");
  expect(shown(img).width).toBeCloseTo(266.667, 2);
});

it("zooms with the mouse wheel, and reads the zoom as a whole percentage", () => {
  const { frame } = openWithPhoto();

  fireEvent.wheel(frame, { deltaY: -100 });

  const slider = screen.getByRole("slider", { name: "Zoom" });
  expect(Number(slider.getAttribute("aria-valuenow"))).toBeCloseTo(1.2214, 3);
  expect(slider.getAttribute("aria-valuetext")).toBe("122%");
});

it("saves the square in view with Enter", async () => {
  const put = vi
    .spyOn(api, "PUT")
    .mockResolvedValue(apiAnswer(200, SAVED) as never);
  const { frame, img, onClose } = openWithPhoto();
  // The photo moves left: the centre goes from 200 to 215.
  fireEvent.keyDown(frame, { key: "ArrowLeft" });

  fireEvent.keyDown(frame, { key: "Enter" });

  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(drawn).toEqual([[img, 65, 0, 300, 300, 0, 0, 512, 512]]);
  const sent = (sentBody(put) as FormData).get("file") as File;
  expect(sent.type).toBe("image/jpeg");
  expect(await screen.findByText("Photo saved")).toBeDefined();
});

it("can't be closed while the photo is being saved", async () => {
  let answer: (value: unknown) => void = () => {};
  vi.spyOn(api, "PUT").mockReturnValue(
    new Promise((resolve) => {
      answer = resolve;
    }) as never,
  );
  const { frame, onClose } = openWithPhoto();

  fireEvent.click(screen.getByRole("button", { name: "Save photo" }));

  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Close" }).hasAttribute("disabled"),
    ).toBe(true),
  );
  expect(
    screen.getByRole("button", { name: "Cancel" }).hasAttribute("disabled"),
  ).toBe(true);
  fireEvent.keyDown(frame, { key: "Escape" });
  expect(onClose).not.toHaveBeenCalled();

  answer(apiAnswer(200, SAVED));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
});

it("closes with Escape without saving", () => {
  const put = vi.spyOn(api, "PUT");
  const { frame, onClose } = openWithPhoto();

  fireEvent.keyDown(frame, { key: "Escape" });

  expect(onClose).toHaveBeenCalled();
  expect(put).not.toHaveBeenCalled();
});

it("stays open and says why when the server refuses the photo", async () => {
  vi.spyOn(api, "PUT").mockResolvedValue(
    apiAnswer(429, {
      error: {
        code: "rate_limited",
        message: "Too many photo uploads. Try again in 12 minutes.",
        fields: {},
      },
    }) as never,
  );
  const { onClose } = openWithPhoto();

  fireEvent.click(screen.getByRole("button", { name: "Save photo" }));

  expect(
    await screen.findByText("Too many photo uploads. Try again in 12 minutes."),
  ).toBeDefined();
  expect(onClose).not.toHaveBeenCalled();
});

it("says so when the server can't be reached", async () => {
  vi.spyOn(api, "PUT").mockRejectedValue(new TypeError("Failed to fetch"));
  const { onClose } = openWithPhoto();

  fireEvent.click(screen.getByRole("button", { name: "Save photo" }));

  expect(await screen.findByText(NETWORK_ERROR)).toBeDefined();
  expect(onClose).not.toHaveBeenCalled();
});
