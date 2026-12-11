import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { Toaster } from "@/components/ui/toast";
import { api } from "@/lib/api/client";
import { apiAnswer } from "@/lib/test-utils";

import { DownloadData } from "./download-data";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("saves the zip under the name the server gives it", async () => {
  const get = vi.spyOn(api, "GET").mockResolvedValue({
    data: new Blob(["zip"], { type: "application/zip" }),
    response: new Response(null, {
      status: 200,
      headers: {
        "content-disposition": 'attachment; filename="wearwise-2026-10-21.zip"',
      },
    }),
  } as never);
  URL.createObjectURL = vi.fn(() => "blob:export");
  URL.revokeObjectURL = vi.fn();
  const clicked: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    clicked.push(this.download);
  });
  render(<DownloadData />);

  fireEvent.click(screen.getByRole("button", { name: "Download my data" }));

  await waitFor(() => expect(clicked).toEqual(["wearwise-2026-10-21.zip"]));
  // Through the API client, which refreshes an expired sign-in first.
  expect(get).toHaveBeenCalledWith("/api/v1/account/export", {
    parseAs: "blob",
  });
});

it("says why when the server refuses", async () => {
  vi.spyOn(api, "GET").mockResolvedValue(
    apiAnswer(429, {
      error: {
        code: "rate_limited",
        message:
          "You've downloaded your data a few times this hour. Try again later.",
      },
    }) as never,
  );
  render(
    <>
      <DownloadData />
      <Toaster />
    </>,
  );

  fireEvent.click(screen.getByRole("button", { name: "Download my data" }));

  expect(
    await screen.findByText(
      "You've downloaded your data a few times this hour. Try again later.",
    ),
  ).toBeDefined();
});
