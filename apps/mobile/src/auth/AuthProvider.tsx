/**
 * Who is signed in, for every screen. On start, a stored sign-in is resumed by asking the API
 * who it belongs to; when the API says the phone is signed out (a refused refresh), the app
 * goes back to the welcome screen.
 */
import type { components } from "@wearwise/api-client";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { api } from "../api/client";
import { askAgain } from "../api/query";
import { WEB_URL } from "../api/config";
import { type ApiProblem, NETWORK_ERROR, readApiError } from "../api/errors";
import { isReachable, onReachedAgain } from "../offline/connection";
import {
  forgetSaved,
  rememberUser,
  restoreSaved,
  savedUser,
} from "../offline/saved";
import { thisDevice } from "./device";
import { challengeFor, makeVerifier } from "./pkce";
import { refreshStore } from "./refreshStore";
import {
  endSession,
  hasStoredSession,
  onSignedOut,
  startSession,
} from "./session";

export type User = components["schemas"]["UserOut"];

type State =
  | { status: "checking" }
  | { status: "signed-out" }
  | { status: "unreachable" }
  | { status: "signed-in"; user: User };

/** What a sign-in attempt came to: signed in, or the API's problem to show. */
export type Result = { ok: true } | { ok: false; problem: ApiProblem };

type Auth = {
  state: State;
  /** Opened on the saved copy: the API still has to say who this phone is signed in as. */
  unconfirmed: boolean;
  logIn: (email: string, password: string) => Promise<Result>;
  register: (name: string, email: string, password: string) => Promise<Result>;
  startDemo: (section: "menswear" | "womenswear") => Promise<Result>;
  /** Null when the person closed the browser without finishing. */
  signInWithGoogle: () => Promise<Result | null>;
  requestPasswordReset: (email: string) => Promise<Result>;
  logOut: () => Promise<void>;
  retry: () => void;
  /** Onboarding was finished or skipped: the app moves on to Home. */
  finishedOnboarding: () => void;
  /** The account as the API now has it, after a change in Settings such as the name. */
  accountChanged: (user: User) => void;
};

const AuthContext = createContext<Auth | null>(null);

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth needs an AuthProvider above it");
  return auth;
}

/** The signed-in person; only on screens behind the sign-in. */
export function useUser(): User {
  const { state } = useAuth();
  if (state.status !== "signed-in")
    throw new Error("useUser is only for signed-in screens");
  return state.user;
}

const failed = (problem: ApiProblem): Result => ({ ok: false, problem });
const BUSY: ApiProblem = {
  code: "busy",
  message: "Already signing in. Wait a moment.",
  fields: {},
};
// How long an app open on the saved copy waits after a fault on the server before asking again.
const ASK_AGAIN_MS = 30_000;
const STORAGE_ERROR =
  "Your phone couldn't keep you signed in. Unlock it, then try again.";
const offline = (): Result =>
  failed({ code: "network", message: NETWORK_ERROR, fields: {} });

// Where Google hands the app its one-time code (D71). `wearwise://auth/google` in a build of
// the app; Expo Go's own address while developing.
const GOOGLE_RETURN = Linking.createURL("auth/google");

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: "checking" });
  const [attempt, setAttempt] = useState(0);

  const [unconfirmed, setUnconfirmed] = useState(false);
  const unconfirmedNow = useRef(false);
  useEffect(() => {
    unconfirmedNow.current = unconfirmed;
  }, [unconfirmed]);

  useEffect(
    () =>
      onSignedOut(() => {
        setUnconfirmed(false);
        setState({ status: "signed-out" });
      }),
    [],
  );

  useEffect(() => {
    let cancelled = false;
    let later: ReturnType<typeof setTimeout> | undefined;
    const confirmed = (user: User) => {
      setUnconfirmed(false);
      askAgain();
      // Anyone who logged out, or in as someone else, while this was on its way stays so.
      setState((current) =>
        current.status === "checking" ||
        (current.status === "signed-in" && current.user.id === user.id)
          ? { status: "signed-in", user }
          : current,
      );
    };
    const openSaved = (): boolean => {
      const user = savedUser();
      if (!user || !restoreSaved()) return false;
      setUnconfirmed(true);
      setState((current) =>
        current.status === "checking" ? { status: "signed-in", user } : current,
      );
      return true;
    };
    // WearWise answered, but with a fault. An app open on the saved copy stays, and asks later.
    const faulty = () => {
      setState((current) =>
        current.status === "checking" ? { status: "unreachable" } : current,
      );
      later = setTimeout(() => {
        if (unconfirmedNow.current) setAttempt((n) => n + 1);
      }, ASK_AGAIN_MS);
    };
    (async () => {
      if (!(await hasStoredSession())) {
        if (cancelled) return;
        setState((current) =>
          current.status === "checking" ? { status: "signed-out" } : current,
        );
        // A locked phone can't read its sign-in; only one that isn't there ends the copy.
        const token = await refreshStore.get().catch(() => "unreadable");
        if (token === null) forgetSaved();
        return;
      }
      if (cancelled) return;
      // Without a connection there's no use in waiting for the answer.
      if (!isReachable()) openSaved();
      try {
        const { data, response } = await api.GET("/api/v1/auth/me");
        if (cancelled) return;
        if (data) confirmed(data);
        // A 401 means signed out, and the listener has heard; anything else is a fault.
        else if (response.status !== 401) faulty();
      } catch {
        if (cancelled) return;
        // Renewing the sign-in can fail on a fault too, which isn't a lost connection.
        if (isReachable() || !openSaved()) faulty();
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(later);
    };
  }, [attempt]);

  useEffect(
    () =>
      unconfirmed ? onReachedAgain(() => setAttempt((n) => n + 1)) : undefined,
    [unconfirmed],
  );

  // Kept for a start without a connection, with every later change to the account.
  useEffect(() => {
    if (state.status === "signed-in") rememberUser(state.user);
  }, [state]);

  const signedIn = useCallback(
    async (tokens: {
      access_token: string;
      refresh_token: string;
      user: User;
    }): Promise<Result> => {
      try {
        await startSession(tokens);
      } catch {
        // The phone couldn't keep the sign-in (its secure storage refused). Forget it, and sign
        // this new session out on the API too, so it doesn't linger in the devices list.
        await endSession().catch(() => undefined);
        void api
          .POST("/api/v1/auth/app/logout", {
            body: { refresh_token: tokens.refresh_token },
          })
          .catch(() => undefined);
        return failed({ code: "storage", message: STORAGE_ERROR, fields: {} });
      }
      setState({ status: "signed-in", user: tokens.user });
      return { ok: true };
    },
    [],
  );

  // One sign-in at a time: a second (a double tap, or Google while the form is sending) would
  // replace the first and leave its session behind on the API.
  const signingIn = useRef(false);
  const exclusive = useCallback(
    async <T,>(work: () => Promise<T>): Promise<T | Result> => {
      if (signingIn.current) return failed(BUSY);
      signingIn.current = true;
      try {
        return await work();
      } finally {
        signingIn.current = false;
      }
    },
    [],
  );

  const logIn = useCallback(
    (email: string, password: string): Promise<Result> =>
      exclusive(async () => {
        try {
          const { data, error } = await api.POST("/api/v1/auth/app/login", {
            body: { email: email.trim(), password, device: thisDevice() },
          });
          if (!data) return failed(readApiError(error));
          return await signedIn(data);
        } catch {
          return offline();
        }
      }),
    [exclusive, signedIn],
  );

  const register = useCallback(
    (name: string, email: string, password: string): Promise<Result> =>
      exclusive(async () => {
        try {
          const { data, error } = await api.POST("/api/v1/auth/app/register", {
            body: {
              name: name.trim() || null,
              email: email.trim(),
              password,
              device: thisDevice(),
            },
          });
          if (!data) return failed(readApiError(error));
          return await signedIn(data);
        } catch {
          return offline();
        }
      }),
    [exclusive, signedIn],
  );

  const startDemo = useCallback(
    (section: "menswear" | "womenswear"): Promise<Result> =>
      exclusive(async () => {
        try {
          const { data, error } = await api.POST("/api/v1/auth/app/demo", {
            body: { section, device: thisDevice() },
          });
          if (!data) return failed(readApiError(error));
          return await signedIn(data);
        } catch {
          return offline();
        }
      }),
    [exclusive, signedIn],
  );

  const signInWithGoogle = useCallback(
    (): Promise<Result | null> =>
      exclusive(async () => {
        const verifier = makeVerifier();
        const challenge = await challengeFor(verifier);
        const query = new URLSearchParams({
          client: "app",
          return: GOOGLE_RETURN,
          challenge,
        });
        // Through the website, like its own Google button: Google comes back to the website's
        // address, and the sign-in's short cookie has to be on that same address.
        const start = `${WEB_URL}/api/v1/auth/google/start?${query.toString()}`;
        const outcome = await WebBrowser.openAuthSessionAsync(
          start,
          GOOGLE_RETURN,
        );
        if (outcome.type !== "success") return null;
        const params = Linking.parse(outcome.url).queryParams ?? {};
        const code = typeof params.code === "string" ? params.code : null;
        if (!code) {
          return failed({
            code: typeof params.error === "string" ? params.error : "google",
            message: "Google sign-in didn't finish. Try again.",
            fields: {},
          });
        }
        try {
          const { data, error } = await api.POST(
            "/api/v1/auth/app/google/exchange",
            { body: { code, verifier, device: thisDevice() } },
          );
          if (!data) return failed(readApiError(error));
          return await signedIn(data);
        } catch {
          return offline();
        }
      }),
    [exclusive, signedIn],
  );

  const requestPasswordReset = useCallback(
    async (email: string): Promise<Result> => {
      try {
        const { error, response } = await api.POST(
          "/api/v1/auth/password-reset",
          { body: { email: email.trim() } },
        );
        return response.ok ? { ok: true } : failed(readApiError(error));
      } catch {
        return offline();
      }
    },
    [],
  );

  const logOut = useCallback(async () => {
    const token = await refreshStore.get().catch(() => null);
    try {
      // The phone forgets the sign-in first, so a dead connection can't hold Log out up.
      await endSession();
    } finally {
      // Then it signs this phone out on the API, which needs only the refresh token.
      if (token) {
        void api
          .POST("/api/v1/auth/app/logout", { body: { refresh_token: token } })
          .catch(() => undefined);
      }
    }
  }, []);

  const finishedOnboarding = useCallback(() => {
    setState((current) =>
      current.status === "signed-in"
        ? {
            status: "signed-in",
            user: { ...current.user, onboarding_completed: true },
          }
        : current,
    );
  }, []);

  const accountChanged = useCallback((user: User) => {
    setState((current) =>
      current.status === "signed-in" ? { status: "signed-in", user } : current,
    );
  }, []);

  const retry = useCallback(() => {
    setState({ status: "checking" });
    setAttempt((n) => n + 1);
  }, []);

  const value = useMemo(
    () => ({
      state,
      unconfirmed,
      logIn,
      register,
      startDemo,
      signInWithGoogle,
      requestPasswordReset,
      logOut,
      retry,
      finishedOnboarding,
      accountChanged,
    }),
    [
      state,
      unconfirmed,
      logIn,
      register,
      startDemo,
      signInWithGoogle,
      requestPasswordReset,
      logOut,
      retry,
      finishedOnboarding,
      accountChanged,
    ],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
