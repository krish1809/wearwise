import { render } from "@testing-library/react-native";
import type { ReactElement } from "react";

import { type Scheme, ThemeProvider } from "../theme";

/** Renders inside the theme, in light unless asked for dark. */
export function renderThemed(ui: ReactElement, scheme: Scheme = "light") {
  return render(<ThemeProvider initialPreference={scheme}>{ui}</ThemeProvider>);
}
