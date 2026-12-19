import { render, screen } from "@testing-library/react-native";

import Start from "../../app/index";

it("names the app on the first screen", async () => {
  await render(<Start />);

  expect(screen.getByRole("header", { name: "WearWise" })).toBeOnTheScreen();
});
