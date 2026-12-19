import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Text } from "react-native";

import Onboarding from "../../app/onboarding";
import { AuthProvider, type User, useAuth } from "../auth/AuthProvider";
import { refreshStore } from "../auth/refreshStore";
import { resetSession, startSession } from "../auth/session";
import type { SectionFormProps } from "../profile/forms/SectionForm";
import type { Profile } from "../profile/profile";
import { PROFILE_SECTIONS } from "../profile/sections";
import { json, network } from "../test/network";
import { makeProfile, REFERENCE } from "../test/profileData";
import { renderThemed } from "../test/render";

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
}));

const USER: User = {
  id: "u1",
  email: "sam@example.com",
  name: "Sam Lee",
  onboarding_completed: false,
  is_demo: false,
  created_at: "2026-12-19T10:00:00Z",
  demo_ends_at: null,
};

const PATCH = "PATCH /api/v1/profile";
const FINISH = "POST /api/v1/onboarding/finish";

/** The API for a signed-in person with this profile; a save answers with the changes made. */
function api(profile: Profile, extra = {}) {
  let current = profile;
  return network({
    "GET /api/v1/auth/me": () => json(200, USER),
    "GET /api/v1/profile": () => json(200, current),
    "GET /api/v1/reference": () => json(200, REFERENCE),
    [PATCH]: (body) => {
      current = { ...current, ...(body as Partial<Profile>) };
      return json(200, current);
    },
    [FINISH]: () => new Response(null, { status: 204 }),
    ...extra,
  });
}

/** Whether the app would move on to Home. */
function Onboarded() {
  const { state } = useAuth();
  const done = state.status === "signed-in" && state.user.onboarding_completed;
  return <Text testID="onboarded">{done ? "yes" : "no"}</Text>;
}

async function renderSignedIn(ui: ReactElement) {
  await startSession({ access_token: "access-1", refresh_token: "refresh-1" });
  const client = new QueryClient({
    // No garbage-collection timer, so Jest can exit when the tests end.
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  await renderThemed(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <Onboarded />
        {ui}
      </AuthProvider>
    </QueryClientProvider>,
  );
}

const onboarded = () => screen.getByTestId("onboarded");
const press = (name: string) =>
  fireEvent.press(screen.getByRole("button", { name }));

beforeEach(async () => {
  resetSession();
  await refreshStore.clear();
});

test("Skip all ends onboarding at once and moves on", async () => {
  const { bodies } = api(makeProfile());
  await renderSignedIn(<Onboarding />);
  expect(
    await screen.findByRole("header", { name: "What you shop" }),
  ).toBeOnTheScreen();
  expect(screen.getByText("Step 1 of 6")).toBeOnTheScreen();

  await press("Skip all");

  await waitFor(() => expect(onboarded()).toHaveTextContent("yes"));
  expect(bodies(FINISH)).toEqual([{ skipped: true }]);
  expect(bodies(PATCH)).toEqual([]);
});

test("Continue saves the step, Skip moves on without saving, Back goes back", async () => {
  const { bodies } = api(makeProfile());
  await renderSignedIn(<Onboarding />);
  await screen.findByRole("header", { name: "What you shop" });

  await fireEvent.press(screen.getByRole("togglebutton", { name: "Menswear" }));
  await press("Continue");

  expect(
    await screen.findByRole("header", { name: "Sizes and fit" }),
  ).toBeOnTheScreen();
  expect(bodies(PATCH)[0]).toMatchObject({
    sections: ["menswear"],
    onboarding_step: 1,
  });

  await press("Skip this step");
  expect(
    await screen.findByRole("header", { name: "Measurements" }),
  ).toBeOnTheScreen();
  expect(bodies(PATCH)[1]).toEqual({ onboarding_step: 2 });

  await press("Back");
  expect(
    await screen.findByRole("header", { name: "Sizes and fit" }),
  ).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Skip all" })).toBeNull();
});

test("onboarding picks up at the step reached last time", async () => {
  api(makeProfile({ onboarding_step: 3 }));
  await renderSignedIn(<Onboarding />);

  expect(
    await screen.findByRole("header", { name: "Occasions" }),
  ).toBeOnTheScreen();
  expect(screen.getByText("Step 4 of 6")).toBeOnTheScreen();
});

test("Finish on the last step saves it and ends onboarding", async () => {
  const { bodies } = api(makeProfile({ onboarding_step: 5 }));
  await renderSignedIn(<Onboarding />);
  await screen.findByRole("header", { name: "Budget" });

  await fireEvent.changeText(
    screen.getByLabelText("Monthly clothing budget, in rupees (₹)"),
    "5,000",
  );
  await press("Finish");

  await waitFor(() => expect(onboarded()).toHaveTextContent("yes"));
  expect(bodies(PATCH)[0]).toMatchObject({
    budget_monthly: 500_000,
    onboarding_step: 6,
  });
  expect(bodies(FINISH)).toEqual([{ skipped: false }]);
});

test("a save the API refuses keeps the step and says why", async () => {
  const message = "Choose sections from the list.";
  api(makeProfile(), {
    [PATCH]: () =>
      json(422, {
        error: {
          code: "validation_error",
          message,
          fields: { sections: "Choose sections from the list." },
        },
      }),
  });
  await renderSignedIn(<Onboarding />);
  await screen.findByRole("header", { name: "What you shop" });

  await press("Continue");

  expect(await screen.findAllByText(message)).not.toHaveLength(0);
  expect(
    screen.getByRole("header", { name: "What you shop" }),
  ).toBeOnTheScreen();
});

test("when the profile can't load, Try again loads it", async () => {
  let fail = true;
  api(makeProfile(), {
    "GET /api/v1/profile": () =>
      fail
        ? json(500, { error: { code: "internal", message: "Broken." } })
        : json(200, makeProfile()),
  });
  await renderSignedIn(<Onboarding />);

  expect(await screen.findByText("Couldn't reach WearWise")).toBeOnTheScreen();
  fail = false;
  await press("Try again");

  expect(
    await screen.findByRole("header", { name: "What you shop" }),
  ).toBeOnTheScreen();
});

// The forms on their own, as onboarding and (from slice 7) Settings use them.

function formFor(id: string, profile = makeProfile()) {
  const section = PROFILE_SECTIONS.find((s) => s.id === id)!;
  const saved = jest.fn();
  function Form() {
    const props: SectionFormProps = {
      profile,
      reference: REFERENCE,
      onSaved: saved,
      actions: ({ save }) => (
        <Text accessibilityRole="button" onPress={save}>
          Save
        </Text>
      ),
    };
    return <section.Form {...props} />;
  }
  return { Form, saved };
}

test("measurements typed in inches are saved in cm, and untouched ones stay exact", async () => {
  const { bodies } = api(makeProfile());
  const { Form, saved } = formFor(
    "measurements",
    makeProfile({ height_cm: 175.3 }),
  );
  await renderSignedIn(<Form />);

  await fireEvent.press(screen.getByRole("radio", { name: "Inches" }));
  expect(screen.getByLabelText("Height (inches)")).toHaveDisplayValue("69");
  await fireEvent.changeText(screen.getByLabelText("Waist (inches)"), "32");
  await press("Save");

  await waitFor(() => expect(saved).toHaveBeenCalled());
  expect(bodies(PATCH)[0]).toMatchObject({
    units: "in",
    height_cm: 175.3,
    measurements: { waist: 81.3 },
  });
});

test("a measurement out of range is caught before saving", async () => {
  const { bodies } = api(makeProfile());
  const { Form } = formFor("measurements");
  await renderSignedIn(<Form />);

  await fireEvent.changeText(screen.getByLabelText("Height (cm)"), "500");
  await press("Save");

  expect(
    screen.getByText("Enter a number between 50 and 250 cm."),
  ).toBeOnTheScreen();
  expect(screen.getByText("Check the highlighted fields.")).toBeOnTheScreen();
  expect(bodies(PATCH)).toEqual([]);
});

test("a colour is loved or avoided, not both", async () => {
  const { bodies } = api(makeProfile());
  const { Form, saved } = formFor("style");
  await renderSignedIn(<Form />);

  const navy = screen.getAllByRole("togglebutton", { name: "Navy" });
  await fireEvent.press(navy[0]); // loved
  await fireEvent.press(navy[1]); // then avoided
  await fireEvent.press(
    screen.getByRole("togglebutton", { name: /^Minimal\./ }),
  );
  await press("Save");

  await waitFor(() => expect(saved).toHaveBeenCalled());
  expect(bodies(PATCH)[0]).toEqual({
    style_profile_ids: ["minimal"],
    preferred_colors: [],
    avoided_colors: ["navy"],
  });
});

test("a sizing system without a size is caught", async () => {
  const { bodies } = api(makeProfile());
  const { Form } = formFor(
    "sizes",
    makeProfile({ sizes: { top: { label: "", system: "eu" } } }),
  );
  await renderSignedIn(<Form />);

  await press("Save");

  expect(
    screen.getByText("Enter a size, or set the sizing system back to Any."),
  ).toBeOnTheScreen();
  expect(bodies(PATCH)).toEqual([]);
});

test("a budget that isn't an amount is caught", async () => {
  const { bodies } = api(makeProfile());
  const { Form } = formFor("budget");
  await renderSignedIn(<Form />);

  await fireEvent.changeText(screen.getByLabelText("Tops"), "lots");
  await press("Save");

  expect(
    screen.getByText("Enter an amount in rupees, up to ₹1,00,00,000."),
  ).toBeOnTheScreen();
  expect(bodies(PATCH)).toEqual([]);
});

test("the city is picked from the matches, so the forecast has its coordinates", async () => {
  const { bodies } = api(makeProfile(), {
    "GET /api/v1/places": () =>
      json(200, [
        {
          label: "Hyderabad, Telangana, India",
          latitude: 17.38,
          longitude: 78.47,
        },
        {
          label: "Hyderabad, Sindh, Pakistan",
          latitude: 25.39,
          longitude: 68.37,
        },
      ]),
  });
  const { Form, saved } = formFor("about");
  await renderSignedIn(<Form />);

  await fireEvent.changeText(screen.getByLabelText("City"), "Hyderabad");
  await press("Find");
  await fireEvent.press(
    await screen.findByRole("radio", { name: "Hyderabad, Telangana, India" }),
  );
  expect(screen.getByText("Hyderabad, Telangana, India")).toBeOnTheScreen();
  await press("Save");

  await waitFor(() => expect(saved).toHaveBeenCalled());
  expect(bodies(PATCH)[0]).toMatchObject({
    city: "Hyderabad, Telangana, India",
    latitude: 17.38,
    longitude: 78.47,
    manual_weather: null,
  });
});
