import { useRouter } from "expo-router";
import { useRef, useState } from "react";

import { AuthScreen } from "../src/auth/AuthScreen";
import { useAuth } from "../src/auth/AuthProvider";
import { Alert, AppText, Button, TextField } from "../src/components";

/**
 * Asks for the reset email. The emailed link opens the website, where the new password is set;
 * then the person logs in here with it.
 */
export default function ForgotPassword() {
  const router = useRouter();
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  // The keyboard's Send key isn't stopped by the button's spinner; one email per request.
  const sending = useRef(false);

  async function send() {
    if (sending.current) return;
    if (!email.trim()) {
      setProblem("Enter your email address.");
      return;
    }
    sending.current = true;
    setBusy(true);
    setProblem(null);
    const result = await requestPasswordReset(email);
    sending.current = false;
    if (result.ok) setSent(true);
    else setProblem(result.problem.message);
    setBusy(false);
  }

  return (
    <AuthScreen title="Forgot your password" back>
      {sent ? (
        <Alert>
          If there&apos;s an account for that address, a link to set a new
          password is on its way. It works for an hour.
        </Alert>
      ) : (
        <>
          <AppText color="ink-soft">
            We&apos;ll send a link to set a new one.
          </AppText>
          {problem && <Alert tone="error">{problem}</Alert>}
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="username"
            returnKeyType="send"
            onSubmitEditing={() => void send()}
          />
          <Button
            label="Send the link"
            loading={busy}
            onPress={() => void send()}
          />
        </>
      )}
      <Button
        label="Back to log in"
        variant="quiet"
        onPress={() => router.replace("/login")}
      />
    </AuthScreen>
  );
}
