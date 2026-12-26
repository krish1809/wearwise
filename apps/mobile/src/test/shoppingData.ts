import type { Analysis, Candidate, Gaps } from "../shopping/shopping";

// Made up for tests, as the website's components/shopping/test-data.ts; never shown to anyone.
export function candidate(overrides: Partial<Candidate> = {}): Candidate {
  return {
    id: "c1",
    source: "manual",
    archetype_id: null,
    name: null,
    display_name: "Navy chinos",
    brand: null,
    url: null,
    image_url: null,
    size_label: null,
    price: 180000,
    currency: "INR",
    price_checked_at: "2026-10-18T10:00:00Z",
    target_price: null,
    category_id: "chinos",
    slot: "bottom",
    color_primary: "navy",
    color_secondary: null,
    color_hex: null,
    pattern: "solid",
    fabric: "cotton",
    fit: null,
    formality: 3,
    warmth: 1,
    seasons: [],
    status: "considering",
    notes: null,
    remind_on: null,
    reminder_due: false,
    item_id: null,
    photo: null,
    verdict: null,
    created_at: "2026-10-18T10:00:00Z",
    updated_at: "2026-10-18T10:00:00Z",
    ...overrides,
  };
}

export function owned(id: string, display_name: string, slot = "top") {
  return {
    id,
    display_name,
    category_id: "casual_shirt",
    slot,
    color_primary: "navy",
    color_hex: null,
    status: "available",
    archived: false,
    photo: null,
  };
}

export const SHIRT = owned("shirt", "White shirt");

export function analysis(overrides: Partial<Analysis> = {}): Analysis {
  return {
    kind: "core",
    verdict: "buy",
    reasons: [
      { code: "opens", kind: "positive", text: "A first outfit for college." },
      { code: "like", kind: "caution", text: "Similar to your black chinos." },
    ],
    new_outfits: 6,
    coverage_gain: 2.5,
    cells: [
      { occasion_id: "college", season: "summer", before: 12, added: 4 },
      { occasion_id: "college", season: "monsoon", before: 0, added: 3 },
    ],
    matches: [{ item: SHIRT, score: 0.82 }],
    closest: owned("black", "Black chinos", "bottom"),
    redundancy: 0.71,
    rescued: [],
    examples: [
      {
        template_id: "separates",
        pieces: [
          { item: SHIRT, candidate: false },
          { item: null, candidate: true },
        ],
      },
    ],
    cost_per_new_outfit: 30000,
    projected: null,
    usual_spend: 200000,
    within_budget: true,
    engine_version: "1.2",
    ...overrides,
  };
}

export function gaps(overrides: Partial<Gaps> = {}): Gaps {
  return {
    needs_occasions: false,
    covered: false,
    gaps: [
      {
        staples: [
          {
            id: "white_sneakers",
            name: "White sneakers",
            category_id: "sneakers",
            slot: "footwear",
            color: "white",
            hex: "#FFFFFF",
            pattern: "solid",
            fabric: "leather",
            group_id: "footwear",
            usual_spend: null,
            on_list: false,
          },
        ],
        coverage_gain: 3.2,
        new_outfits: 4,
        cells: [{ occasion_id: "college", season: "summer", added: 4 }],
        reason: "4 new good outfits, for college.",
      },
    ],
    ...overrides,
  };
}
