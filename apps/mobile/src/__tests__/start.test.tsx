import { screen } from "@testing-library/react-native";

import Welcome from "../../app/welcome";
import { AuthProvider } from "../auth/AuthProvider";
import { renderThemed } from "../test/render";

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));

async function renderWelcome() {
  await renderThemed(
    <AuthProvider>
      <Welcome />
    </AuthProvider>,
  );
}

test("the welcome screen offers an account, log in, and the demo", async () => {
  await renderWelcome();
  expect(
    screen.getByRole("header", { name: "Know what to wear." }),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole("button", { name: "Create an account" }),
  ).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Log in" })).toBeOnTheScreen();
  expect(
    screen.getByRole("button", { name: "A menswear wardrobe" }),
  ).toBeOnTheScreen();
});

test("a development build links to the style guide", async () => {
  await renderWelcome();
  expect(
    screen.getByRole("button", { name: "Open the style guide" }),
  ).toBeOnTheScreen();
});
