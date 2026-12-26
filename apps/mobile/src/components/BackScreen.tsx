import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "../theme";
import { BackLink } from "./BackLink";

type Props = {
  /** Where it goes back to: "My Week". */
  back: string;
  onBack: () => void;
  children: ReactNode;
};

/** The frame of a page opened from another: a way back, then the page. */
export function BackScreen({ back, onBack, children }: Props) {
  const insets = useSafeAreaInsets();
  const { space } = useTheme();
  return (
    // The scroll area starts below the status bar, so nothing passes behind the clock.
    <KeyboardAvoidingView
      style={{ flex: 1, paddingTop: insets.top }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: space[4],
          paddingTop: space[2],
          paddingBottom: insets.bottom + space[5],
          gap: space[4],
          width: "100%",
          maxWidth: 720,
          alignSelf: "center",
        }}
      >
        <BackLink
          label={back}
          accessibilityLabel={
            back === "Back"
              ? back
              : `Back to ${back === "Trips" ? "your trips" : back}`
          }
          onPress={onBack}
        />
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
