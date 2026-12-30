import { describe, expect, it } from "vitest";

import taxonomy from "../../../seed/taxonomy.json";
import { garmentDrawing, seamColor } from "./garments";

describe("the drawings of clothes", () => {
  it("has one for every category in the seed", () => {
    const missing = taxonomy.categories
      .map((c) => c.id)
      .filter((id) => garmentDrawing({ category_id: id }) === null);
    expect(missing).toEqual([]);
  });

  it("draws a category someone added themselves by its slot", () => {
    expect(garmentDrawing({ category_id: "custom_1", slot: "footwear" })).toBe(
      garmentDrawing({ category_id: "sneakers", slot: "footwear" }),
    );
  });

  it("has none for a piece it can't tell apart", () => {
    expect(
      garmentDrawing({ category_id: "custom_1", slot: "other_accessory" }),
    ).toBeNull();
    expect(garmentDrawing(null)).toBeNull();
  });

  it("draws the seams dark on light clothes and light on dark ones", () => {
    expect(seamColor("#F5F5F2")).toBe("#1c1e26");
    expect(seamColor("#1F2A44")).toBe("#ffffff");
  });
});
