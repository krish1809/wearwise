"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api/client";
import { readApiError } from "@/lib/api/errors";
import { waitUntilAwake } from "@/lib/api/waking";
import { meQueryKey, safeNextPath } from "@/lib/auth";
import { useSlow } from "@/lib/hooks";
import { cn, focusRing } from "@/lib/utils";

export const providersQueryKey = ["auth", "providers"] as const;

/** What the API's callback sends back in `?error=`, in words. */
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

const NOT_REACHED =
  "Couldn't reach WearWise. Check your connection and try again in a minute.";

/** Google's standard four-colour G. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className="size-5">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

/**
 * "Continue with Google" first, then a divider before the email and password form, as
 * Google's guidelines ask. Shown only when the API says Google sign-in works here. In
 * development, "Sign in as…" too, when the API allows it.
 */
export function GoogleSignIn() {
  const params = useSearchParams();
  const providers = useQuery({
    queryKey: providersQueryKey,
    queryFn: async () => {
      const { data } = await api.GET("/api/v1/auth/providers");
      return data ?? { password: true, google: false, dev_login: false };
    },
    staleTime: 5 * 60_000,
  });
  const [connecting, setConnecting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const slow = useSlow(connecting);

  const fromGoogle = params.get("error");
  const message = problem ?? (fromGoogle ? GOOGLE_ERRORS[fromGoogle] : null);

  async function continueWithGoogle() {
    setProblem(null);
    setConnecting(true);
    // A full-page visit can't wait out a sleeping server, so wait here first.
    if (!(await waitUntilAwake())) {
      setConnecting(false);
      setProblem(NOT_REACHED);
      return;
    }
    const next = params.get("next");
    const query = next ? `?${new URLSearchParams({ next })}` : "";
    // An API route, not a page: it must be a full-page visit, which the router can't make.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/api/v1/auth/google/start${query}`);
  }

  if (providers.isPending) {
    // The same height as the button and divider, so the form doesn't jump.
    return (
      <div className="mt-8" aria-hidden>
        <Skeleton className="h-11" />
        <div className="mt-6 h-5" />
      </div>
    );
  }
  const { google, dev_login: devLogin } = providers.data ?? {};
  if (!google && !devLogin) {
    // Google's answer still needs explaining when Google has since been switched off.
    return message ? (
      <Alert tone="error" className="mt-8">
        {message}
      </Alert>
    ) : null;
  }

  return (
    <div className="mt-8 flex flex-col gap-4">
      {message && <Alert tone="error">{message}</Alert>}
      {google && (
        <button
          type="button"
          onClick={() => void continueWithGoogle()}
          disabled={connecting}
          aria-busy={connecting || undefined}
          className={cn(
            "google-button inline-flex min-h-11 items-center justify-center gap-3 rounded-lg border px-4 font-medium transition-colors disabled:cursor-progress",
            focusRing,
          )}
        >
          <GoogleMark />
          {connecting ? "Connecting…" : "Continue with Google"}
        </button>
      )}
      {slow && (
        <p role="status" className="text-sm text-ink-soft">
          Waking the server. The first request after a quiet spell can take up
          to a minute.
        </p>
      )}
      {devLogin && <DevSignIn />}
      <div className="flex items-center gap-3 text-sm text-ink-soft">
        <span className="h-px flex-1 bg-line" />
        or
        <span className="h-px flex-1 bg-line" />
      </div>
    </div>
  );
}

/** Development only: sign in as any address, with no password. */
function DevSignIn() {
  const router = useRouter();
  const params = useSearchParams();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { data, error: problem } = await api.POST(
        "/api/v1/auth/dev-login",
        { body: { email } },
      );
      if (!data) {
        setError(readApiError(problem).message);
        return;
      }
      queryClient.setQueryData(meQueryKey, data);
      router.replace(
        safeNextPath(
          params.get("next"),
          data.onboarding_completed ? "/home" : "/onboarding",
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(event) => void signIn(event)}
      className="flex flex-col gap-2 rounded-lg border border-dashed border-line-strong p-3"
    >
      <label htmlFor="dev-email" className="text-sm text-ink-soft">
        Development only: sign in as…
      </label>
      <div className="flex gap-2">
        <Input
          id="dev-email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="sam@example.com"
        />
        <Button type="submit" variant="secondary" loading={busy}>
          Sign in
        </Button>
      </div>
      {error && <p className="text-sm text-skip">{error}</p>}
    </form>
  );
}
