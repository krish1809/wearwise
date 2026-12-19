import { useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth, useUser } from "../src/auth/AuthProvider";
import { Alert, AppText, Button } from "../src/components";
import { useTheme } from "../src/theme";

// The signed-in screen until Home arrives in M15's fifth slice: who is signed in, and Log out.
export default function SignedIn() {
  const { space } = useTheme();
  const insets = useSafeAreaInsets();
  const user = useUser();
  const { logOut } = useAuth();
  const [leaving, setLeaving] = useState(false);
  return (
    <View
      style={{
        flex: 1,
        gap: space[3],
        padding: space[4],
        paddingTop: insets.top + space[4],
      }}
    >
      <AppText variant="heading" accessibilityRole="header">
        {user.name ? `Hello, ${user.name}` : "You're signed in"}
      </AppText>
      <AppText color="ink-soft">Signed in as {user.email}</AppText>
      {user.is_demo && (
        <Alert>Demo account: a sample wardrobe, yours for a day.</Alert>
      )}
      <Button
        label="Log out"
        variant="secondary"
        loading={leaving}
        onPress={() => {
          setLeaving(true);
          // The phone forgets the sign-in even if this fails; the button comes back to retry.
          logOut().catch(() => setLeaving(false));
        }}
      />
    </View>
  );
}
