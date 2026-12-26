import { useRouter } from "expo-router";
import { View } from "react-native";

import { Alert, Button } from "../components";
import { useTheme } from "../theme";

/** Shown in place of a verdict until the person says what they dress for. */
export function NeedsOccasions() {
  const { space } = useTheme();
  const router = useRouter();
  return (
    <View style={{ gap: space[1], alignItems: "flex-start" }}>
      <Alert>
        Choose the occasions you dress for (under Style in Settings, or your
        usual week in My Week) so WearWise can tell what a piece would add.
      </Alert>
      <Button
        label="Open Settings"
        variant="secondary"
        onPress={() => router.navigate("/settings")}
      />
    </View>
  );
}
