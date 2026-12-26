import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BackLink } from "../components";
import { useTheme } from "../theme";

type Props = { back: string; onBack: () => void; children: ReactNode };

/** The frame the trips' screens share: a way back, then the page. */
export function TripScreen({ back, onBack, children }: Props) {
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
          accessibilityLabel={`Back to ${back === "Trips" ? "your trips" : back}`}
          onPress={onBack}
        />
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
