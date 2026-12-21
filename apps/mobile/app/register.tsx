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

/** The API's rule (backend/app/services/password_policy.py), checked here first to save a round trip. */
const PASSWORD_MIN_LENGTH = 12;

const FIELDS = ["name", "email", "password"] as const;
type Field = (typeof FIELDS)[number];
type Problems = Partial<Record<Field | "form", string>>;

function check(name: string, email: string, password: string): Problems {
  const problems: Problems = {};
  if (name.trim().length > 100) problems.name = "Use 100 characters or fewer.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
    problems.email = "Enter an email address like sam@example.com.";
  if (password.length < PASSWORD_MIN_LENGTH)
    problems.password = `Use at least ${PASSWORD_MIN_LENGTH} characters.`;
  return problems;
}

export default function Register() {
  const { space } = useTheme();
  const router = useRouter();
  const { register } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [problems, setProblems] = useState<Problems>({});
  const [busy, setBusy] = useState(false);
  const nameField = useRef<TextFieldHandle>(null);
  const emailField = useRef<TextFieldHandle>(null);
  const passwordField = useRef<TextFieldHandle>(null);
  // The keyboard's Go key isn't stopped by the button's spinner, so a second press waits here.
  const sending = useRef(false);

  /** Focus the first field with a problem, so a screen reader reads its message. */
  function focusFirst(problems: Problems) {
    if (problems.name) nameField.current?.focus();
    else if (problems.email) emailField.current?.focus();
    else if (problems.password) passwordField.current?.focus();
  }

  async function submit() {
    if (sending.current) return;
    const found = check(name, email, password);
    setProblems(found);
    if (Object.keys(found).length > 0) return focusFirst(found);

    sending.current = true;
    setBusy(true);
    const result = await register(name, email, password);
    sending.current = false;
    if (result.ok) return; // The app moves to the signed-in screens.
    const { fields, message } = result.problem;
    const onFields: Problems = {};
    for (const field of FIELDS)
      if (fields[field]) onFields[field] = fields[field];
    setProblems(
      Object.keys(onFields).length > 0 ? onFields : { form: message },
    );
    focusFirst(onFields);
    setBusy(false);
  }

  return (
    <AuthScreen title="Create an account" back>
      <AppText color="ink-soft">
        Google, or an email and a password, is all it takes. Everything else is
        optional and can wait.
      </AppText>
      <GoogleButton />
      {problems.form && <Alert tone="error">{problems.form}</Alert>}
      <TextField
        ref={nameField}
        label="Name (optional)"
        testID="register-name"
        value={name}
        onChangeText={setName}
        error={problems.name}
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        onSubmitEditing={() => emailField.current?.focus()}
        submitBehavior="submit"
      />
      <TextField
        ref={emailField}
        label="Email"
        testID="register-email"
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
        testID="register-password"
        hint={`At least ${PASSWORD_MIN_LENGTH} characters. A short sentence works well.`}
        value={password}
        onChangeText={setPassword}
        error={problems.password}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
      />
      <Button
        label="Create account"
        loading={busy}
        onPress={() => void submit()}
      />
      <View style={{ gap: space[1], marginTop: space[2] }}>
        <AppText color="ink-soft">Already have an account?</AppText>
        <Button
          label="Log in"
          variant="secondary"
          onPress={() => router.replace("/login")}
        />
      </View>
    </AuthScreen>
  );
}
