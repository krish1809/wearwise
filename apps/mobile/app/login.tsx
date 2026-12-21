import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { View } from "react-native";

import { AuthScreen } from "../src/auth/AuthScreen";
import { useAuth } from "../src/auth/AuthProvider";
import { GoogleButton } from "../src/auth/GoogleButton";
import {
  Alert,
  AppText,
  Button,
  TextField,
  type TextFieldHandle,
} from "../src/components";
import { useTheme } from "../src/theme";

type Problems = { email?: string; password?: string; form?: string };

export default function LogIn() {
  const { space } = useTheme();
  const router = useRouter();
  const { logIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [problems, setProblems] = useState<Problems>({});
  const [busy, setBusy] = useState(false);
  const emailField = useRef<TextFieldHandle>(null);
  const passwordField = useRef<TextFieldHandle>(null);
  // The keyboard's Go key isn't stopped by the button's spinner, so a second press waits here.
  const sending = useRef(false);

  async function submit() {
    if (sending.current) return;
    // The website's checks, before anything is sent.
    const missing: Problems = {};
    if (!email.trim()) missing.email = "Enter your email address.";
    if (!password) missing.password = "Enter your password.";
    setProblems(missing);
    // Focus moves to the first field to fix, so a screen reader reads its message.
    if (missing.email) return emailField.current?.focus();
    if (missing.password) return passwordField.current?.focus();

    sending.current = true;
    setBusy(true);
    const result = await logIn(email, password);
    sending.current = false;
    // Signed in: the app moves to the signed-in screens.
    if (!result.ok) {
      setProblems({ form: result.problem.message });
      setBusy(false);
    }
  }

  return (
    <AuthScreen title="Log in" back>
      <GoogleButton />
      {problems.form && <Alert tone="error">{problems.form}</Alert>}
      <TextField
        ref={emailField}
        label="Email"
        testID="login-email"
        value={email}
        onChangeText={setEmail}
        error={problems.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="username"
        returnKeyType="next"
        onSubmitEditing={() => passwordField.current?.focus()}
        submitBehavior="submit"
      />
      <TextField
        ref={passwordField}
        label="Password"
        testID="login-password"
        value={password}
        onChangeText={setPassword}
        error={problems.password}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
      />
      <Button label="Log in" loading={busy} onPress={() => void submit()} />
      <Button
        label="Forgot your password?"
        variant="quiet"
        onPress={() => router.push("/forgot-password")}
      />
      <View style={{ gap: space[1], marginTop: space[2] }}>
        <AppText color="ink-soft">New to WearWise?</AppText>
        <Button
          label="Create an account"
          variant="secondary"
          onPress={() => router.replace("/register")}
        />
      </View>
    </AuthScreen>
  );
}
