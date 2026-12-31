import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Activity } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { makeProfile, REFERENCE } from "@/components/profile/test-data";
import { CATEGORIES, makeItem } from "@/components/wardrobe/test-data";
import { api } from "@/lib/api/client";
import { apiAnswer, renderWithQueries } from "@/lib/test-utils";

import { AddSeveral } from "./add-several-content";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

// jsdom can't decode images; the real resizing is checked in the browser.
vi.mock("@/lib/photo-upload", async (original) => ({
  ...(await original<typeof import("@/lib/photo-upload")>()),
  preparePhoto: async (file: File) => new Blob([file.name]),
}));

type Answer = ReturnType<typeof apiAnswer>;
let uploads: number;
let cleaned: string[];
let saved: Record<string, unknown>[];
/** Answers for the uploads and the saves in turn; past the end, they work. */
let uploadAnswers: (Answer | undefined)[];
let saveAnswers: (Answer | "lost" | undefined)[];
/** Uploads wait for this. */
let gate: Promise<void>;
let atOnce: number;
let most: number;

const photo = (id: string, colour: string | null = "navy") =>
  apiAnswer(201, {
    id,
    url: `/api/v1/photos/${id}/full`,
    thumb_url: `/api/v1/photos/${id}/thumb`,
    width: 1200,
    height: 1600,
    dominant_hex: "#1F2A44",
    suggested_color: colour,
  });

const refusal = (status: number, message: string, fields = {}) =>
  apiAnswer(status, { error: { code: "refused", message, fields } });

beforeEach(() => {
  uploads = 0;
  cleaned = [];
  saved = [];
  uploadAnswers = [];
  saveAnswers = [];
  gate = Promise.resolve();
  atOnce = 0;
  most = 0;
  push.mockClear();
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(api, "POST").mockImplementation((async (
    path: string,
    options: { body?: unknown; params?: { path: { photo_id: string } } },
  ) => {
    if (path === "/api/v1/items") {
      saved.push(options.body as Record<string, unknown>);
      const answer = saveAnswers[saved.length - 1];
      if (answer === "lost") throw new TypeError("Failed to fetch");
      return answer ?? apiAnswer(201, makeItem({ id: `item-${saved.length}` }));
    }
    atOnce += 1;
    most = Math.max(most, atOnce);
    await gate;
    await new Promise((resolve) => setTimeout(resolve, 1));
    atOnce -= 1;
    if (path === "/api/v1/photos/{photo_id}/cutout") {
      const id = options.params!.path.photo_id;
      cleaned.push(id);
      return photo(`${id}-clean`, "orange");
    }
    uploads += 1;
    return uploadAnswers[uploads - 1] ?? photo(`photo-${uploads}`);
  }) as never);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function choose(count: number) {
  const files = Array.from(
    { length: count },
    (_, i) => new File(["x"], `${i}.jpg`, { type: "image/jpeg" }),
  );
  fireEvent.change(document.querySelector('input[type="file"]')!, {
    target: { files },
  });
}

function open(count: number) {
  renderWithQueries(
    <AddSeveral
      reference={REFERENCE}
      categories={CATEGORIES}
      profile={makeProfile({ sections: ["menswear"] })}
    />,
  );
  choose(count);
}

const piece = (n: number) =>
  within(screen.getByRole("group", { name: `Piece ${n}` }));
const pick = (n: number, label: string, value: string) =>
  fireEvent.change(piece(n).getByLabelText(label), { target: { value } });
const press = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole("button", { name }));
const uploaded = (count: number) =>
  screen.findByText(new RegExp(`^${count} items? on the list`));

it("uploads the photos one after another and saves each as an item", async () => {
  open(3);
  await uploaded(3);
  expect(most).toBe(1);

  pick(1, "Category", "tshirt");
  pick(2, "Category", "sneakers");
  pick(2, "Main colour", "orange");
  pick(3, "Category", "tshirt");
  press("Add 3 items");

  await waitFor(() => expect(push).toHaveBeenCalledWith("/wardrobe"));
  expect(saved).toEqual([
    {
      category_id: "tshirt",
      color_primary: "navy",
      color_hex: "#1F2A44",
      photo_id: "photo-1",
    },
    {
      category_id: "sneakers",
      color_primary: "orange",
      color_hex: "#1F2A44",
      photo_id: "photo-2",
    },
    {
      category_id: "tshirt",
      color_primary: "navy",
      color_hex: "#1F2A44",
      photo_id: "photo-3",
    },
  ]);
});

it("adds the pieces that are ready and keeps the rest", async () => {
  open(2);
  await uploaded(2);
  press("Add items");
  expect(saved).toHaveLength(0);
  expect(screen.getAllByText("Choose what kind of item it is.")).toHaveLength(
    2,
  );

  pick(2, "Category", "tshirt");
  const button = screen.getByRole("button", { name: "Add 1 item" });
  // Two quick presses add it once.
  act(() => {
    button.click();
    button.click();
  });

  await uploaded(1);
  expect(saved.map((body) => body.photo_id)).toEqual(["photo-2"]);
  expect(piece(1).getByText("Choose what kind of item it is.")).toBeDefined();
  expect(push).not.toHaveBeenCalled();
});

it("keeps a piece the API refuses, with the reason, and never sends a saved one again", async () => {
  saveAnswers = [
    undefined,
    refusal(422, "Check the highlighted fields.", {
      photo_id: "That photo isn't available. Upload it again.",
    }),
  ];
  open(2);
  await uploaded(2);
  pick(1, "Category", "tshirt");
  pick(2, "Category", "tshirt");
  press("Add 2 items");

  expect(await screen.findByText(/has to be uploaded again/)).toBeDefined();
  press("Try again");
  await screen.findByText("1 item on the list, 1 ready to add.");
  press("Add 1 item");
  await waitFor(() => expect(push).toHaveBeenCalled());
  expect(saved.map((body) => body.photo_id)).toEqual([
    "photo-1",
    "photo-2",
    "photo-3",
  ]);
});

it("offers a failed upload again; the others carry on", async () => {
  uploadAnswers = [refusal(422, "x", { file: "That isn't a photo." })];
  open(2);
  await uploaded(2);
  expect(piece(1).getByText("That isn't a photo.")).toBeDefined();
  expect(
    piece(2).getByRole("button", { name: "Remove background" }),
  ).toBeDefined();

  press("Try again");
  await waitFor(() =>
    expect(
      piece(1).getByRole("button", { name: "Remove background" }),
    ).toBeDefined(),
  );
  expect(piece(1).queryByText("That isn't a photo.")).toBeNull();
});

it("removes every background, keeping a chosen colour, and goes back to the original", async () => {
  open(2);
  await uploaded(2);
  pick(2, "Main colour", "multi");
  press("Remove all backgrounds");
  await waitFor(() =>
    expect(
      screen.getAllByRole("button", { name: "Use the original" }),
    ).toHaveLength(2),
  );
  expect(cleaned).toEqual(["photo-1", "photo-2"]);
  expect(most).toBe(1);
  const colour = (n: number) =>
    (piece(n).getByLabelText("Main colour") as HTMLSelectElement).value;
  expect([colour(1), colour(2)]).toEqual(["orange", "multi"]);

  fireEvent.click(piece(1).getByRole("button", { name: "Use the original" }));
  expect(colour(1)).toBe("navy");
  pick(1, "Category", "tshirt");
  pick(2, "Category", "tshirt");
  press("Add 2 items");
  await waitFor(() => expect(saved).toHaveLength(2));
  expect(saved.map((body) => body.photo_id)).toEqual([
    "photo-1",
    "photo-2-clean",
  ]);
});

it("doesn't upload a photo taken off the list while it waited", async () => {
  let release = () => {};
  gate = new Promise((resolve) => (release = resolve));
  open(3);
  press("Take piece 2 off the list");
  release();
  await uploaded(2);
  expect(uploads).toBe(2);
});

it("takes 20 photos and says how many were left out", async () => {
  open(23);
  expect(screen.getAllByRole("group", { name: /^Piece/ })).toHaveLength(20);
  expect(screen.getByText(/3 photos were left out/)).toBeDefined();
  expect(
    screen.getByRole("button", { name: "Choose more photos" }),
  ).toHaveProperty("disabled", true);
  // Twenty in a row; more than the usual second on a busy computer.
  await screen.findByText(/^20 items on the list/, undefined, {
    timeout: 10_000,
  });
}, 15_000);

it("waits while the page is hidden, and carries on when it's shown again", async () => {
  const page = (mode: "visible" | "hidden") => (
    <QueryClientProvider client={client}>
      <Activity mode={mode}>
        <AddSeveral
          reference={REFERENCE}
          categories={CATEGORIES}
          profile={makeProfile({ sections: ["menswear"] })}
        />
      </Activity>
    </QueryClientProvider>
  );
  const client = new QueryClient();
  let release = () => {};
  gate = new Promise((resolve) => (release = resolve));
  const { rerender } = render(page("visible"));
  choose(3);
  await waitFor(() => expect(atOnce).toBe(1));
  rerender(page("hidden"));
  release();
  await waitFor(() => expect(uploads).toBe(1));
  await new Promise((resolve) => setTimeout(resolve, 30));
  expect(uploads).toBe(1);

  rerender(page("visible"));
  await uploaded(3);
  expect(uploads).toBe(3);
});

it("doesn't make a second item when a save's answer is lost", async () => {
  open(2);
  await uploaded(2);
  pick(1, "Category", "tshirt");
  pick(2, "Category", "tshirt");
  // Saved, but the connection drops before the answer; then the API knows the photo is used.
  saveAnswers = [
    "lost",
    refusal(422, "x", { photo_id: "That photo isn't available." }),
  ];
  press("Add 2 items");
  expect(await screen.findByText(/WearWise didn't answer/)).toBeDefined();
  // The rest weren't tried, and a new photo, which could make a second item, isn't offered.
  expect(saved).toHaveLength(1);
  expect(
    piece(1).getByRole("button", { name: "Remove background" }),
  ).toHaveProperty("disabled", true);

  press("Add 2 items");
  expect(await screen.findByText(/was probably saved already/)).toBeDefined();
  await uploaded(1);
});
