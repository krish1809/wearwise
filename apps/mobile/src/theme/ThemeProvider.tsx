import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Appearance, useColorScheme } from "react-native";

import {
  readPreference,
  savePreference,
  type ThemePreference,
} from "./preference";
import { makeTheme, type Scheme, type Theme } from "./theme";

type ThemeContextValue = {
  theme: Theme;
  preference: ThemePreference;
  setPreference: (value: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

type Props = {
  children: ReactNode;
  /** For tests and the style guide: start from this choice instead of the saved one. */
  initialPreference?: ThemePreference;
};

/** Follows the phone's light or dark setting unless a choice was saved (docs/DESIGN_SYSTEM.md). */
export function ThemeProvider({ children, initialPreference }: Props) {
  const [preference, setPreferenceState] = useState<ThemePreference>(
    () => initialPreference ?? readPreference(),
  );
  const system = useColorScheme();

  // The phone's own parts (sheets, alerts, the keyboard) follow the choice too.
  useEffect(() => {
    Appearance.setColorScheme(
      preference === "system" ? "unspecified" : preference,
    );
  }, [preference]);

  const setPreference = useCallback((value: ThemePreference) => {
    savePreference(value);
    setPreferenceState(value);
  }, []);

  const scheme: Scheme =
    preference === "system"
      ? system === "dark"
        ? "dark"
        : "light"
      : preference;
  const value = useMemo(
    () => ({ theme: makeTheme(scheme), preference, setPreference }),
    [scheme, preference, setPreference],
  );
  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

function useThemeContext(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme needs a ThemeProvider above it");
  return value;
}

export function useTheme(): Theme {
  return useThemeContext().theme;
}

export function useThemePreference(): [
  ThemePreference,
  (value: ThemePreference) => void,
] {
  const { preference, setPreference } = useThemeContext();
  return [preference, setPreference];
}
