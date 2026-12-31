import { Stack } from "expo-router";

import { Button, ErrorState } from "../components";
import { WithOfflineBanner } from "../offline/OfflineBanner";
import { Screen, Waiting } from "../startup/StartGate";
import { useTheme } from "../theme";
import { useAuth } from "./AuthProvider";

/**
 * The app's screens, split by whether someone is signed in. A signed-out person can only open
 * the sign-in screens; a signed-in person can't open them, and sees onboarding until it's
 * finished or skipped (and can come back to it from Home). When that changes (signing in,
 * logging out, or the API ending the sign-in), the app moves to the right side at once.
 */
export function AuthGate() {
  const { colors } = useTheme();
  const { state, unconfirmed, retry } = useAuth();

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
  // Until onboarding is finished or skipped, signing in picks it up again (as on the website).
  const onboarded = signedIn && state.user.onboarding_completed;
  const start = !signedIn ? "welcome" : onboarded ? "(tabs)" : "onboarding";
  return (
    <WithOfflineBanner signedIn={signedIn} unconfirmed={unconfirmed}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.paper },
        }}
      >
        {/* A blocked screen is replaced by the right start screen, in the same render. */}
        <Stack.Protected guard={onboarded} redirectTo={{ name: start }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="guide" />
          <Stack.Screen name="insights/index" />
          <Stack.Screen name="insights/coverage" />
          <Stack.Screen name="item/[id]" />
          <Stack.Screen name="item/new" />
          <Stack.Screen name="item/several" />
          <Stack.Screen name="item/edit/[id]" />
          <Stack.Screen name="laundry" />
          <Stack.Screen name="outfit/[id]" />
          <Stack.Screen name="outfit/new" />
          <Stack.Screen name="outfit/edit/[id]" />
          <Stack.Screen name="picks" />
          <Stack.Screen name="remix" />
          <Stack.Screen name="shopping/index" />
          <Stack.Screen name="shopping/new" />
          <Stack.Screen name="shopping/[id]" />
          <Stack.Screen name="shopping/budget" />
          <Stack.Screen name="shopping/compare" />
          <Stack.Screen name="shopping/plan" />
          <Stack.Screen name="shopping/edit/[id]" />
          <Stack.Screen name="stylist" />
          <Stack.Screen name="suggest" />
          <Stack.Screen name="trips/index" />
          <Stack.Screen name="trips/new" />
          <Stack.Screen name="trips/[id]" />
          <Stack.Screen name="worn/index" />
          <Stack.Screen name="worn/new" />
        </Stack.Protected>
        {/* Open after it's done too, for Home's "Finish setup" once it was skipped. */}
        <Stack.Protected guard={signedIn} redirectTo={{ name: start }}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn} redirectTo={{ name: start }}>
          <Stack.Screen name="welcome" />
          <Stack.Screen name="login" />
          <Stack.Screen name="register" />
          <Stack.Screen name="forgot-password" />
        </Stack.Protected>
        <Stack.Screen name="auth/google" />
        <Stack.Screen name="styleguide" />
      </Stack>
    </WithOfflineBanner>
  );
}
