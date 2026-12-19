import { useState } from "react";
import { View } from "react-native";

import { Alert, Button } from "../components";
import { useAppConfig } from "../startup/StartGate";
import { useTheme } from "../theme";
import { useAuth } from "./AuthProvider";

/** What the API's callback sends back in `?error=`, in words; the website's wording. */
export const GOOGLE_ERRORS: Record<string, string> = {
  google_cancelled:
    "You cancelled signing in with Google. Try again, or use your email and password.",
  google_unavailable:
    "Google sign-in isn't available right now. Try again, or use your email and password.",
  google_state: "That took too long. Try again.",
  google_email_unverified:
    "Google hasn't confirmed that email address, so it can't be used to sign in. Use your email and password instead.",
  google_account:
    "That Google account can't be used here. Log in with your email and password, or choose another Google account.",
  google_rate_limited: "Too many attempts. Wait a few minutes and try again.",
};

/** "Continue with Google", only when the API says Google sign-in is set up. */
export function GoogleButton() {
  const { space } = useTheme();
  const { features } = useAppConfig();
  const { signInWithGoogle } = useAuth();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (!features.google) return null;

  async function start() {
    setBusy(true);
    setProblem(null);
    const result = await signInWithGoogle();
    // Signed in: the app moves on. Closed without finishing (null): nothing to say.
    if (result && !result.ok) {
      setProblem(GOOGLE_ERRORS[result.problem.code] ?? result.problem.message);
    }
    setBusy(false);
  }

  return (
    <View style={{ gap: space[2] }}>
      {problem && <Alert tone="error">{problem}</Alert>}
      <Button
        label="Continue with Google"
        variant="secondary"
        loading={busy}
        onPress={() => void start()}
      />
    </View>
  );
}
