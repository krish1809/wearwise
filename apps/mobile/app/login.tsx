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
  const passwordField = useRef<TextFieldHandle>(null);

  async function submit() {
    // The website's checks, before anything is sent.
    const missing: Problems = {};
    if (!email.trim()) missing.email = "Enter your email address.";
    if (!password) missing.password = "Enter your password.";
    setProblems(missing);
    if (missing.email || missing.password) return;

    setBusy(true);
    const result = await logIn(email, password);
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
        label="Email"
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
