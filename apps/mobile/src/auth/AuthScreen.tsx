import { useRouter } from "expo-router";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText } from "../components";
import { useTheme } from "../theme";

type Props = {
  title: string;
  /** Shows a Back button to the screen before, or the welcome screen. */
  back?: boolean;
  children: ReactNode;
};

/** The frame of the sign-in screens: a title, and a form that stays above the keyboard. */
export function AuthScreen({ title, back = false, children }: Props) {
  const { colors, minTarget, space } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          padding: space[4],
          paddingTop: insets.top + space[3],
          paddingBottom: insets.bottom + space[5],
          gap: space[4],
          // Phones in landscape and tablets keep the form a readable width.
          width: "100%",
          maxWidth: 480,
          alignSelf: "center",
        }}
      >
        {back && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            hitSlop={space[1]}
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace("/welcome")
            }
            style={{
              flexDirection: "row",
              alignItems: "center",
              alignSelf: "flex-start",
              minHeight: minTarget,
              marginLeft: -space[1],
            }}
          >
            <ChevronLeft size={24} color={colors.ink} />
            <AppText variant="label">Back</AppText>
          </Pressable>
        )}
        <AppText variant="heading" accessibilityRole="header">
          {title}
        </AppText>
        <View style={{ gap: space[3] }}>{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
