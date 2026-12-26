import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Alert as NativeAlert } from "react-native";

import Settings from "../../app/(tabs)/settings";
import { AuthProvider, type User, useAuth } from "../auth/AuthProvider";
import { refreshStore } from "../auth/refreshStore";
import { resetSession, startSession } from "../auth/session";
import { toast } from "../components";
import { json, network } from "../test/network";
import { makeProfile, REFERENCE } from "../test/profileData";
import { renderThemed } from "../test/render";

const USER: User = {
  id: "u1",
  email: "sam@example.com",
  name: "Sam Lee",
  onboarding_completed: true,
  is_demo: false,
  created_at: "2026-12-19T10:00:00Z",
  demo_ends_at: null,
};

const NOTE = {
  id: "n1",
  brand: "Uniqlo",
  size_notes: "M in shirts",
  quality_notes: null,
  price_notes: null,
  created_at: "2026-12-19T10:00:00Z",
  updated_at: "2026-12-19T10:00:00Z",
};

function api(overrides: Parameters<typeof network>[0] = {}) {
  return network({
    "GET /api/v1/auth/me": () => json(200, USER),
    "GET /api/v1/reference": () => json(200, REFERENCE),
    "GET /api/v1/profile": () =>
      json(200, makeProfile({ occasion_ids: ["college"] })),
    "GET /api/v1/brand-notes": () => json(200, []),
    ...overrides,
  });
}

function SignedInOnly({ children }: { children: ReactElement }) {
  const { state } = useAuth();
  return state.status === "signed-in" ? children : null;
}

async function renderSignedIn(ui: ReactElement) {
  await startSession({ access_token: "access-1", refresh_token: "refresh-1" });
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  await renderThemed(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <SignedInOnly>{ui}</SignedInOnly>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

const tab = (name: string) => screen.getByRole("tab", { name });

beforeEach(async () => {
  resetSession();
  await refreshStore.clear();
  jest.clearAllMocks();
});

test("the tabs show the website's sections", async () => {
  api();
  await renderSignedIn(<Settings />);

  expect(
    await screen.findByRole("header", { name: "What you shop" }),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole("header", { name: "Measurements" }),
  ).toBeOnTheScreen();
  expect(tab("Profile")).toBeSelected();

  await fireEvent.press(tab("Style"));
  expect(screen.getByRole("header", { name: "Occasions" })).toBeOnTheScreen();
  expect(screen.queryByRole("header", { name: "What you shop" })).toBeNull();

  await fireEvent.press(tab("Budget"));
  expect(screen.getByRole("header", { name: "Budget" })).toBeOnTheScreen();
});

test("More offers the stylist only where it's switched on", async () => {
  let available = false;
  api({
    "GET /api/v1/ai/status": () => json(200, { available, reason: null }),
  });
  await renderSignedIn(<Settings />);
  await screen.findByRole("header", { name: "What you shop" });
  expect(screen.getByRole("button", { name: "Style Guide" })).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Stylist" })).toBeNull();

  await screen.unmount();
  available = true;
  await renderSignedIn(<Settings />);
  expect(
    await screen.findByRole("button", { name: "Stylist" }),
  ).toBeOnTheScreen();
});

test("a section saves, and Clear answers empties it with an Undo", async () => {
  const { bodies } = api({
    "PATCH /api/v1/profile": (body) =>
      // As the API: a cleared field comes back empty, never null.
      json(
        200,
        makeProfile(
          Object.fromEntries(
            Object.entries(body as Record<string, unknown>).filter(
              ([, value]) => value !== null,
            ),
          ),
        ),
      ),
  });
  await renderSignedIn(<Settings />);
  await screen.findByRole("header", { name: "What you shop" });
  await fireEvent.press(tab("Style"));

  await fireEvent.press(screen.getByRole("button", { name: "Save occasions" }));
  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith("Occasions saved"),
  );
  expect(bodies("PATCH /api/v1/profile")[0]).toEqual({
    occasion_ids: ["college"],
  });

  await fireEvent.press(
    screen.getByRole("button", { name: "Clear occasions" }),
  );
  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith(
      "Occasions cleared",
      expect.objectContaining({
        action: expect.objectContaining({ label: "Undo" }),
      }),
    ),
  );
  expect(bodies("PATCH /api/v1/profile")[1]).toEqual({ occasion_ids: null });

  const undo = jest
    .mocked(toast.success)
    .mock.calls.find(([message]) => message === "Occasions cleared")![1]!
    .action as { onClick: () => void };
  await act(async () => undo.onClick());
  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith("Occasions restored"),
  );
  expect(bodies("PATCH /api/v1/profile")[2]).toEqual({
    occasion_ids: ["college"],
  });
});

test("brand notes: none yet, a brand is needed, then a note is added", async () => {
  const { bodies } = api({
    "POST /api/v1/brand-notes": () => json(201, NOTE),
  });
  await renderSignedIn(<Settings />);
  await screen.findByRole("header", { name: "What you shop" });
  await fireEvent.press(tab("Brands"));

  expect(await screen.findByText("No brand notes yet")).toBeOnTheScreen();
  await fireEvent.press(
    screen.getByRole("button", { name: "Add a brand note" }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Add note" }));
  expect(screen.getByText("Enter the brand's name.")).toBeOnTheScreen();
  expect(bodies("POST /api/v1/brand-notes")).toHaveLength(0);

  await fireEvent.changeText(screen.getByLabelText("Brand"), " Uniqlo ");
  await fireEvent.changeText(
    screen.getByLabelText("Size (optional)"),
    "M in shirts",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Add note" }));

  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith("Brand note added"),
  );
  expect(bodies("POST /api/v1/brand-notes")[0]).toEqual({
    brand: "Uniqlo",
    size_notes: "M in shirts",
    quality_notes: null,
    price_notes: null,
  });
});

test("a brand note is deleted only after the confirm", async () => {
  const confirm = jest.spyOn(NativeAlert, "alert");
  const { bodies } = api({
    "GET /api/v1/brand-notes": () => json(200, [NOTE]),
    "DELETE /api/v1/brand-notes/n1": () => new Response(null, { status: 204 }),
  });
  await renderSignedIn(<Settings />);
  await screen.findByRole("header", { name: "What you shop" });
  await fireEvent.press(tab("Brands"));

  await fireEvent.press(
    await screen.findByRole("button", { name: "Delete Uniqlo" }),
  );
  expect(confirm.mock.calls[0][0]).toBe("Delete the note for Uniqlo?");
  expect(bodies("DELETE /api/v1/brand-notes/n1")).toHaveLength(0);
  await act(async () => {
    confirm.mock.calls[0][2]!.find((b) => b.text === "Delete note")!.onPress!();
  });

  await waitFor(() =>
    expect(toast.success).toHaveBeenCalledWith("Brand note deleted"),
  );
  expect(bodies("DELETE /api/v1/brand-notes/n1")).toHaveLength(1);
});

test("the account tab saves the name, shows the email, and logs out", async () => {
  const { bodies } = api({
    "PATCH /api/v1/account": () => json(200, { ...USER, name: "Sam" }),
    "POST /api/v1/auth/app/logout": () => new Response(null, { status: 204 }),
  });
  await renderSignedIn(<Settings />);
  await screen.findByRole("header", { name: "What you shop" });
  await fireEvent.press(tab("Account"));

  expect(screen.getByText("sam@example.com")).toBeOnTheScreen();
  const name = screen.getByLabelText("Name (optional)");
  expect(name).toHaveDisplayValue("Sam Lee");
  await fireEvent.changeText(name, "  ");
  await fireEvent.press(screen.getByRole("button", { name: "Save name" }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Name saved"));
  // Blank clears the name.
  expect(bodies("PATCH /api/v1/account")[0]).toEqual({ name: null });

  await fireEvent.press(screen.getByRole("button", { name: "Log out" }));
  await waitFor(() =>
    expect(screen.queryByRole("header", { name: "Settings" })).toBeNull(),
  );
  await waitFor(() =>
    expect(bodies("POST /api/v1/auth/app/logout")).toHaveLength(1),
  );
});

test("the theme can follow the phone or be chosen", async () => {
  api();
  await renderSignedIn(<Settings />);
  await screen.findByRole("header", { name: "What you shop" });
  await fireEvent.press(tab("Account"));

  await fireEvent.press(screen.getByRole("radio", { name: "Dark" }));
  expect(screen.getByRole("radio", { name: "Dark" })).toBeChecked();
  expect(screen.getByRole("radio", { name: "Light" })).not.toBeChecked();
});

test("when the profile can't load, Try again loads it", async () => {
  let fails = true;
  api({
    "GET /api/v1/profile": () =>
      fails
        ? json(500, { error: { code: "internal_error", message: "Oops" } })
        : json(200, makeProfile()),
  });
  await renderSignedIn(<Settings />);

  expect(
    await screen.findByText("Couldn't load your profile"),
  ).toBeOnTheScreen();
  fails = false;
  await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  expect(
    await screen.findByRole("header", { name: "What you shop" }),
  ).toBeOnTheScreen();
});
