import { useFonts } from "expo-font";

// The website's two typefaces, bundled into the app (docs/DESIGN_SYSTEM.md, "Type"). Each weight
// is imported on its own, so only these four files ship.
import { BricolageGrotesque_600SemiBold } from "@expo-google-fonts/bricolage-grotesque/600SemiBold";
import { InstrumentSans_400Regular } from "@expo-google-fonts/instrument-sans/400Regular";
import { InstrumentSans_500Medium } from "@expo-google-fonts/instrument-sans/500Medium";
import { InstrumentSans_600SemiBold } from "@expo-google-fonts/instrument-sans/600SemiBold";

/** Font family names. On a phone each weight is its own family, so styles never set fontWeight. */
export const fonts = {
  display: "BricolageGrotesque_600SemiBold",
  text: "InstrumentSans_400Regular",
  textMedium: "InstrumentSans_500Medium",
  textSemiBold: "InstrumentSans_600SemiBold",
} as const;

/** Loads the fonts; true once they're ready, or once loading failed (the system font is used). */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({
    [fonts.display]: BricolageGrotesque_600SemiBold,
    [fonts.text]: InstrumentSans_400Regular,
    [fonts.textMedium]: InstrumentSans_500Medium,
    [fonts.textSemiBold]: InstrumentSans_600SemiBold,
  });
  return loaded || error != null;
}
