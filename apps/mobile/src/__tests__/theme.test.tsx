import { act, render, screen } from "@testing-library/react-native";
import { dark, light } from "@wearwise/tokens";
import { Storage } from "expo-sqlite/kv-store";
import { Appearance, Text } from "react-native";
import * as RN from "react-native";

import { ThemeProvider, useTheme, useThemePreference } from "../theme";

function Probe() {
  const theme = useTheme();
  const [preference, setPreference] = useThemePreference();
  return (
    <>
      <Text testID="scheme">{theme.scheme}</Text>
      <Text testID="paper">{theme.colors.paper}</Text>
      <Text testID="preference">{preference}</Text>
      <Text testID="choose-dark" onPress={() => setPreference("dark")}>
        dark
      </Text>
      <Text testID="choose-system" onPress={() => setPreference("system")}>
        system
      </Text>
    </>
  );
}

const colorScheme = jest.spyOn(RN, "useColorScheme");
const setColorScheme = jest.spyOn(Appearance, "setColorScheme");

beforeEach(() => {
  colorScheme.mockReturnValue("light");
  setColorScheme.mockClear();
  Storage.setItemSync("theme", "");
});

test("follows the phone when nothing was chosen", async () => {
  colorScheme.mockReturnValue("dark");
  await render(
    <ThemeProvider>
      <Probe />
    </ThemeProvider>,
  );
  expect(screen.getByTestId("preference")).toHaveTextContent("system");
  expect(screen.getByTestId("scheme")).toHaveTextContent("dark");
  expect(screen.getByTestId("paper")).toHaveTextContent(dark.paper);
  expect(setColorScheme).toHaveBeenLastCalledWith("unspecified");
});

test("a choice overrides the phone, is saved, and reaches the system's own parts", async () => {
  await render(
    <ThemeProvider>
      <Probe />
    </ThemeProvider>,
  );
  expect(screen.getByTestId("paper")).toHaveTextContent(light.paper);
  await act(() => screen.getByTestId("choose-dark").props.onPress());
  expect(screen.getByTestId("scheme")).toHaveTextContent("dark");
  expect(Storage.getItemSync("theme")).toBe("dark");
  expect(setColorScheme).toHaveBeenLastCalledWith("dark");
});

test("a saved choice is used on the next launch", async () => {
  Storage.setItemSync("theme", "dark");
  await render(
    <ThemeProvider>
      <Probe />
    </ThemeProvider>,
  );
  expect(screen.getByTestId("preference")).toHaveTextContent("dark");
  expect(screen.getByTestId("scheme")).toHaveTextContent("dark");
});

test("choosing 'like this phone' again follows the phone", async () => {
  Storage.setItemSync("theme", "dark");
  await render(
    <ThemeProvider>
      <Probe />
    </ThemeProvider>,
  );
  await act(() => screen.getByTestId("choose-system").props.onPress());
  expect(screen.getByTestId("scheme")).toHaveTextContent("light");
  expect(Storage.getItemSync("theme")).toBe("system");
});

test("useTheme outside the provider says what's missing", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  await expect(render(<Probe />)).rejects.toThrow(
    "useTheme needs a ThemeProvider above it",
  );
});
