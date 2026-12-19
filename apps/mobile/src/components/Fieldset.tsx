import type { ReactNode } from "react";
import { View } from "react-native";

import { useTheme } from "../theme";
import { AppText } from "./AppText";

type Props = {
  /** Names the group, like the website's legend. */
  legend: string;
  hint?: string;
  error?: string;
  children: ReactNode;
};

/** A labelled group of controls, such as chips or radio choices. */
export function Fieldset({ legend, hint, error, children }: Props) {
  const { space } = useTheme();
  return (
    <View style={{ gap: space[1] }}>
      <AppText variant="label" accessibilityRole="header">
        {legend}
      </AppText>
      {hint && (
        <AppText variant="small" color="ink-soft">
          {hint}
        </AppText>
      )}
      {error && (
        <AppText variant="small" color="skip" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      )}
      <View style={{ marginTop: space[0] }}>{children}</View>
    </View>
  );
}
