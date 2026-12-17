"use client";

import { useEffect, useState } from "react";

import { TextLink } from "@/components/text-link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api/client";
import { NETWORK_ERROR, readApiError } from "@/lib/api/errors";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth";
import { useHydrated } from "@/lib/hooks";

/**
 * The link's token: after # in new links, which browsers never send to a server, so it stays
 * out of request logs; after ? in links sent before that, which work for their hour.
 */
function linkToken(): string {
  return (
    new URLSearchParams(window.location.hash.slice(1)).get("token") ??
    new URLSearchParams(window.location.search).get("token") ??
    ""
  );
}

function clearAddressBar(): void {
  window.history.replaceState(null, "", window.location.pathname);
}

// Only the browser can see the part after #, so nothing renders until the page is hydrated.
export function ResetPasswordForm() {
  return useHydrated() ? <NewPassword /> : null;
}

function NewPassword() {
  // Read once, then taken out of the address bar, so it isn't on screen or in a copied link.
  // The browser's own history still has it; it works once, for an hour.
  const [token, setToken] = useState(linkToken);
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    clearAddressBar();
    // A link opened in a tab already on this page changes only the part after #, which
    // doesn't load the page again, so its token is read here.
    function takeNewLink() {
      const found = linkToken();
      clearAddressBar();
      if (!found) return;
      setToken(found);
      setProblem(null);
      setDone(false);
    }
    window.addEventListener("hashchange", takeNewLink);
    return () => window.removeEventListener("hashchange", takeNewLink);
  }, []);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (password.length < PASSWORD_MIN_LENGTH) {
      setProblem(`Use at least ${PASSWORD_MIN_LENGTH} characters.`);
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const { error, response } = await api.POST(
        "/api/v1/auth/password-reset/confirm",
        { body: { token, password } },
      );
      if (response.ok) setDone(true);
      else setProblem(readApiError(error).message);
    } catch {
      setProblem(NETWORK_ERROR);
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <p className="mt-6">
        This link is missing part of it.{" "}
        <TextLink href="/forgot-password">Ask for a new one</TextLink>
      </p>
    );
  }
  if (done) {
    return (
      <div className="mt-8 flex flex-col gap-4">
        <Alert>
          Your new password is set. Every session was logged out, in case
          someone else had the old one.
        </Alert>
        <p>
          <TextLink href="/login">Log in</TextLink>
        </p>
      </div>
    );
  }
  return (
    <form noValidate onSubmit={save} className="mt-8 flex flex-col gap-5">
      {problem && (
        <Alert tone="error">
          {problem}{" "}
          {problem.includes("expired") && (
            <TextLink href="/forgot-password">Ask for a new link</TextLink>
          )}
        </Alert>
      )}
      <Field
        label="New password"
        hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
      >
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
      <Button type="submit" loading={busy}>
        Set the password
      </Button>
    </form>
  );
}
