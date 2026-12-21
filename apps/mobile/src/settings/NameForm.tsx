import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";

import { api } from "../api/client";
import { ApiRequestError, problemFrom, readApiError } from "../api/errors";
import { type User, useAuth } from "../auth/AuthProvider";
import { Button, TextField, toast } from "../components";
import { useTheme } from "../theme";

/** The name WearWise greets the person with, as the website's name-form.tsx. Blank clears it. */
export function NameForm({ user }: { user: User }) {
  const { space } = useTheme();
  const { accountChanged } = useAuth();
  const [name, setName] = useState(user.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: async (value: string | null) => {
      const { data, error: apiError } = await api.PATCH("/api/v1/account", {
        body: { name: value },
      });
      if (data) return data;
      throw new ApiRequestError(readApiError(apiError));
    },
    onSuccess: accountChanged,
  });

  function submit() {
    if (save.isPending) return;
    setError(null);
    save.mutate(name.trim() || null, {
      onSuccess: () => toast.success("Name saved"),
      onError: (failure) => {
        const problem = problemFrom(failure);
        setError(problem.fields.name ?? problem.message);
      },
    });
  }

  return (
    <View style={{ gap: space[2] }}>
      <TextField
        label="Name (optional)"
        testID="settings-name"
        error={error ?? undefined}
        value={name}
        onChangeText={setName}
        autoComplete="name"
        textContentType="name"
        maxLength={100}
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      <View style={{ alignItems: "flex-start" }}>
        <Button
          label="Save name"
          variant="secondary"
          loading={save.isPending}
          onPress={submit}
        />
      </View>
    </View>
  );
}
