import { useState } from "react";
import { View } from "react-native";

import { problemFrom } from "../api/errors";
import { endSession } from "../auth/session";
import { AppText, Button, Card, TextField, toast } from "../components";
import { useTheme } from "../theme";
import { useDeleteAccount } from "./account";

/**
 * Deleting the account, as the website's: the account's email has to be typed out, so it
 * can't happen by accident. The app stores require it inside the app.
 */
export function DeleteAccount({ email }: { email: string }) {
  const { space } = useTheme();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const remove = useDeleteAccount();
  const matches = typed.trim().toLowerCase() === email;

  function confirm() {
    if (!matches || remove.isPending) return;
    setError(null);
    remove.mutate(typed, {
      onSuccess: () => {
        // Gone on the API, so the phone forgets the sign-in; the gate moves to Welcome.
        void endSession().catch(() => undefined);
        toast.success("Your account has been deleted.");
      },
      onError: (failure) => {
        const problem = problemFrom(failure);
        setError(problem.fields.confirm_email ?? problem.message);
      },
    });
  }

  return (
    <Card style={{ gap: space[3] }}>
      <View style={{ gap: space[0] }}>
        <AppText variant="title" accessibilityRole="header">
          Delete account
        </AppText>
        <AppText color="ink-soft">
          Removes your account and everything in it, including every photo,
          straight away. This can&apos;t be undone.
        </AppText>
      </View>
      {open ? (
        <View style={{ gap: space[3] }}>
          <TextField
            label={`Type ${email} to confirm`}
            testID="delete-confirm"
            error={error ?? undefined}
            value={typed}
            onChangeText={setTyped}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            returnKeyType="done"
            onSubmitEditing={confirm}
          />
          <View
            style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}
          >
            <Button
              label="Delete account"
              variant="destructive"
              disabled={!matches}
              loading={remove.isPending}
              onPress={confirm}
            />
            <Button
              label="Cancel"
              variant="secondary"
              disabled={remove.isPending}
              onPress={() => {
                setOpen(false);
                setTyped("");
                setError(null);
              }}
            />
          </View>
        </View>
      ) : (
        <View style={{ alignItems: "flex-start" }}>
          <Button
            label="Delete account"
            variant="destructive"
            onPress={() => setOpen(true)}
          />
        </View>
      )}
    </Card>
  );
}
