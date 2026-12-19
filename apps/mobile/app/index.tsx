import { useRouter } from "expo-router";
import { View } from "react-native";

import { AppText, Button } from "../src/components";
import { useTheme } from "../src/theme";

// The first screen while the app is being built: signing in arrives in M15's fourth slice.
export default function Start() {
  const { space } = useTheme();
  const router = useRouter();
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: space[1],
        padding: space[4],
      }}
    >
      <AppText variant="display" accessibilityRole="header">
        WearWise
      </AppText>
      <AppText color="ink-soft">Your wardrobe, on your phone.</AppText>
      {/* The style guide is for checking the design; release builds don't have it. */}
      {__DEV__ && (
        <View style={{ marginTop: space[4] }}>
          <Button
            label="Open the style guide"
            variant="secondary"
            onPress={() => router.push("/styleguide")}
          />
        </View>
      )}
    </View>
  );
}
