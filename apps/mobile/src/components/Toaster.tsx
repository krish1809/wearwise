import { Toaster as SonnerToaster } from "sonner-native";

import { useTheme } from "../theme";

export { toast } from "sonner-native";

/**
 * Short messages after an action ("Outfit saved"), like the website's; placed once, at the root.
 * At the top: at the bottom they covered the tab bar and buttons such as Edit, and took their taps.
 */
export function Toaster() {
  const { scheme, colors, fonts, radius } = useTheme();
  return (
    <SonnerToaster
      theme={scheme}
      position="top-center"
      toastOptions={{
        style: {
          backgroundColor: colors.surface,
          borderColor: colors.line,
          borderWidth: 1,
          borderRadius: radius.card,
        },
        titleStyle: { color: colors.ink, fontFamily: fonts.textMedium },
        descriptionStyle: { color: colors["ink-soft"], fontFamily: fonts.text },
      }}
    />
  );
}
