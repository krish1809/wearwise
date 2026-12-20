import { useState } from "react";
import { Alert as Confirm, View } from "react-native";

import { problemFrom } from "../api/errors";
import {
  AppText,
  Button,
  Card,
  Skeleton,
  TextField,
  toast,
} from "../components";
import { useTheme } from "../theme";
import {
  type Methods,
  useAddPassword,
  useDisconnectGoogle,
  useMethods,
} from "./account";

/** Google, a password, or both: how this account signs in. As the website's. */
export function SignInMethods() {
  const { space } = useTheme();
  const methods = useMethods();
  return (
    <Card style={{ gap: space[3] }}>
      <View style={{ gap: space[0] }}>
        <AppText variant="title" accessibilityRole="header">
          Sign-in methods
        </AppText>
        <AppText color="ink-soft">The ways you can log in to WearWise.</AppText>
      </View>
      {methods.data ? (
        <View style={{ gap: space[4] }}>
          <GoogleRow methods={methods.data} />
          <PasswordRow methods={methods.data} />
        </View>
      ) : methods.isError ? (
        <AppText>Couldn&apos;t load this. Try again later.</AppText>
      ) : (
        <Skeleton height={96} />
      )}
    </Card>
  );
}

function GoogleRow({ methods }: { methods: Methods }) {
  const { space } = useTheme();
  const disconnect = useDisconnectGoogle();

  function askToDisconnect() {
    Confirm.alert(
      "Disconnect Google?",
      "You'll log in with your email and password. You can connect Google again by choosing it when you log in.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Disconnect",
          style: "destructive",
          onPress: () =>
            disconnect.mutate(undefined, {
              onSuccess: () => toast.success("Google is disconnected."),
              onError: (error) => toast.error(problemFrom(error).message),
            }),
        },
      ],
    );
  }

  return (
    <View style={{ gap: space[1] }}>
      <AppText variant="label">Google</AppText>
      <AppText color="ink-soft">
        {methods.google
          ? methods.google.email
          : "Not connected. Choose “Continue with Google” when you log in, with this address, to connect it."}
      </AppText>
      {!methods.google && !methods.email_confirmed && (
        <AppText color="ink-soft">
          Your address isn&apos;t confirmed yet, so connecting Google replaces
          your password and logs out your other devices. You can set a new
          password afterwards.
        </AppText>
      )}
      {methods.google && !methods.password && (
        <AppText color="ink-soft">
          Add a password before you can disconnect Google.
        </AppText>
      )}
      {methods.google && methods.password && (
        <View style={{ alignItems: "flex-start" }}>
          <Button
            label="Disconnect"
            variant="secondary"
            loading={disconnect.isPending}
            onPress={askToDisconnect}
            accessibilityLabel="Disconnect Google"
          />
        </View>
      )}
    </View>
  );
}

function PasswordRow({ methods }: { methods: Methods }) {
  const { space } = useTheme();
  return (
    <View style={{ gap: space[1] }}>
      <AppText variant="label">Password</AppText>
      <AppText color="ink-soft">
        {methods.password
          ? "Set. To change it, use “Forgot your password?” on the log-in page."
          : methods.add_password_until
            ? "None yet. Add one to log in without Google."
            : "None yet. Sign in again to add a password: it can be added within 10 minutes of signing in."}
      </AppText>
      {!methods.password && methods.add_password_until && <AddPassword />}
    </View>
  );
}

function AddPassword() {
  const { space } = useTheme();
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const add = useAddPassword();

  function submit() {
    if (add.isPending) return;
    setProblem(null);
    add.mutate(password, {
      onSuccess: () => {
        setPassword("");
        toast.success("Password added.");
      },
      onError: (error) => {
        const found = problemFrom(error);
        setProblem(found.fields.password ?? found.message);
      },
    });
  }

  return (
    <View style={{ gap: space[2], marginTop: space[1] }}>
      <TextField
        label="New password"
        error={problem ?? undefined}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        autoCapitalize="none"
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      <View style={{ alignItems: "flex-start" }}>
        <Button
          label="Add a password"
          loading={add.isPending}
          onPress={submit}
        />
      </View>
    </View>
  );
}
