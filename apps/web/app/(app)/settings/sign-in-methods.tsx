"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api/client";
import { ApiRequestError, problemFrom, readApiError } from "@/lib/api/errors";
import type { components } from "@wearwise/api-client";

type Methods = components["schemas"]["MethodsOut"];

const methodsQueryKey = ["auth", "methods"] as const;

/** Google, a password, or both: how this account signs in. */
export function SignInMethods() {
  const params = useSearchParams();
  const methods = useQuery({
    queryKey: methodsQueryKey,
    queryFn: async (): Promise<Methods> => {
      const { data, error } = await api.GET("/api/v1/auth/methods");
      if (data) return data;
      throw new ApiRequestError(readApiError(error));
    },
  });
  const removed = params.get("notice") === "password-removed";

  return (
    <Card>
      <CardTitle>Sign-in methods</CardTitle>
      <CardDescription className="mt-1">
        The ways you can log in to WearWise.
      </CardDescription>
      {removed && (
        <Alert className="mt-4">
          Your old password was removed to keep your account safe. You can set a
          new one now.
        </Alert>
      )}
      <div className="mt-4">
        {methods.data ? (
          <dl className="flex flex-col divide-y divide-line">
            <GoogleRow methods={methods.data} />
            <PasswordRow methods={methods.data} />
          </dl>
        ) : methods.isError ? (
          <p className="text-sm">Couldn&apos;t load this. Try again later.</p>
        ) : (
          <Skeleton className="h-24 w-full" />
        )}
      </div>
    </Card>
  );
}

function GoogleRow({ methods }: { methods: Methods }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const disconnect = useMutation({
    mutationFn: async () => {
      const { error } = await api.DELETE("/api/v1/auth/google");
      if (error) throw new ApiRequestError(readApiError(error));
    },
    onSuccess: () => {
      setOpen(false);
      toast.success("Google is disconnected.");
      void queryClient.invalidateQueries({ queryKey: methodsQueryKey });
    },
    onError: (error) => toast.error(problemFrom(error).message),
  });

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div>
        <dt className="font-medium">Google</dt>
        <dd className="text-sm text-ink-soft">
          {methods.google
            ? methods.google.email
            : "Not connected. Choose “Continue with Google” when you log in, with this address, to connect it."}
        </dd>
        {!methods.google && !methods.email_confirmed && (
          <dd className="text-sm text-ink-soft">
            Your address isn&apos;t confirmed yet, so connecting Google replaces
            your password and logs out your other devices. You can set a new
            password afterwards.
          </dd>
        )}
        {methods.google && !methods.password && (
          <dd className="text-sm text-ink-soft">
            Add a password before you can disconnect Google.
          </dd>
        )}
      </div>
      {methods.google && methods.password && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button variant="secondary">Disconnect</Button>
          </DialogTrigger>
          <DialogContent closeDisabled={disconnect.isPending}>
            <DialogHeader>
              <DialogTitle>Disconnect Google?</DialogTitle>
              <DialogDescription>
                You&apos;ll log in with your email and password. You can connect
                Google again by choosing it when you log in.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="secondary">Cancel</Button>
              </DialogClose>
              <Button
                variant="destructive"
                loading={disconnect.isPending}
                onClick={() => disconnect.mutate()}
              >
                Disconnect
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function PasswordRow({ methods }: { methods: Methods }) {
  return (
    <div className="py-3">
      <dt className="font-medium">Password</dt>
      <dd className="text-sm text-ink-soft">
        {methods.password
          ? "Set. To change it, use “Forgot your password?” on the log-in page."
          : methods.add_password_until
            ? "None yet. Add one to log in without Google."
            : "None yet. Sign in again to add a password: it can be added within 10 minutes of signing in."}
      </dd>
      {!methods.password && methods.add_password_until && <AddPassword />}
    </div>
  );
}

function AddPassword() {
  const queryClient = useQueryClient();
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const add = useMutation({
    mutationFn: async () => {
      const { error } = await api.POST("/api/v1/auth/password", {
        body: { password },
      });
      if (error) throw new ApiRequestError(readApiError(error));
    },
    onSuccess: () => {
      toast.success("Password added.");
      void queryClient.invalidateQueries({ queryKey: methodsQueryKey });
    },
    onError: (error) => {
      const found = problemFrom(error);
      setProblem(found.fields.password ?? found.message);
    },
  });

  return (
    <form
      noValidate
      className="mt-3 flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        setProblem(null);
        add.mutate();
      }}
    >
      <Field label="New password" error={problem ?? undefined}>
        {(control) => (
          <Input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            {...control}
          />
        )}
      </Field>
      <div>
        <Button type="submit" loading={add.isPending}>
          Add a password
        </Button>
      </div>
    </form>
  );
}
