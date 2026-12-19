import { screen } from "@testing-library/react-native";

import Start from "../../app/index";
import { renderThemed } from "../test/render";

jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));

test("the start screen names the app", async () => {
  await renderThemed(<Start />);
  expect(screen.getByRole("header", { name: "WearWise" })).toBeOnTheScreen();
});

test("a development build links to the style guide", async () => {
  await renderThemed(<Start />);
  expect(
    screen.getByRole("button", { name: "Open the style guide" }),
  ).toBeOnTheScreen();
});
