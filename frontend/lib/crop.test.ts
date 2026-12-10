import { expect, it } from "vitest";

import {
  centred,
  clamp,
  MAX_ZOOM,
  MIN_ZOOM,
  moveBy,
  square,
  zoomTo,
} from "./crop";

const landscape = { width: 400, height: 300 };

it("starts with the largest centred square", () => {
  expect(square(centred(landscape), landscape)).toEqual({
    left: 50,
    top: 0,
    side: 300,
  });
});

it("never lets the square leave the photo", () => {
  const start = centred(landscape);

  expect(square(moveBy(start, -500, 0, landscape), landscape).left).toBe(0);
  expect(square(moveBy(start, 500, 0, landscape), landscape).left).toBe(100);
  // At zoom 1 the square already fills the photo's height, so it can't move up or down.
  expect(square(moveBy(start, 0, 80, landscape), landscape).top).toBe(0);
});

it("zooms between its limits, and zooming in makes room to move", () => {
  const start = centred(landscape);

  expect(zoomTo(start, 10, landscape).zoom).toBe(MAX_ZOOM);
  expect(zoomTo(start, 0.2, landscape).zoom).toBe(MIN_ZOOM);
  const zoomed = zoomTo(start, 2, landscape);
  expect(square(zoomed, landscape).side).toBe(150);
  expect(square(moveBy(zoomed, 0, -500, landscape), landscape).top).toBe(0);
  expect(square(moveBy(zoomed, 0, 500, landscape), landscape).top).toBe(150);
});

it("zooming out near an edge pulls the square back inside", () => {
  const corner = moveBy(
    zoomTo(centred(landscape), 4, landscape),
    500,
    500,
    landscape,
  );

  const out = zoomTo(corner, 1, landscape);

  expect(out).toEqual(clamp(out, landscape));
  expect(square(out, landscape)).toEqual({ left: 100, top: 0, side: 300 });
});
