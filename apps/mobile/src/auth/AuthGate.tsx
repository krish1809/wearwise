import { Stack } from "expo-router";

import { Button, ErrorState } from "../components";
import { Screen, Waiting } from "../startup/StartGate";
import { useTheme } from "../theme";
import { useAuth } from "./AuthProvider";

/**
 * The app's screens, split by whether someone is signed in. A signed-out person can only open
 * the sign-in screens; a signed-in person can't open them. When that changes (signing in,
 * logging out, or the API ending the sign-in), the app moves to the right side at once.
 */
export function AuthGate() {
  const { colors } = useTheme();
  const { state, retry } = useAuth();

  if (state.status === "checking") return <Waiting />;
  if (state.status === "unreachable") {
    return (
      <Screen>
        <ErrorState
          title="Couldn't reach WearWise"
          message="Check your connection, then try again."
          action={
            <Button label="Try again" variant="secondary" onPress={retry} />
          }
        />
      </Screen>
    );
  }
  const signedIn = state.status === "signed-in";
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.paper },
      }}
    >
      {/* A blocked screen is replaced by the start of the other side, in the same render. */}
      <Stack.Protected guard={signedIn} redirectTo={{ name: "welcome" }}>
        <Stack.Screen name="index" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn} redirectTo={{ name: "index" }}>
        <Stack.Screen name="welcome" />
        <Stack.Screen name="login" />
        <Stack.Screen name="register" />
        <Stack.Screen name="forgot-password" />
      </Stack.Protected>
      <Stack.Screen name="auth/google" />
      <Stack.Screen name="styleguide" />
    </Stack>
  );
}
