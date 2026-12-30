import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import type { ReactElement } from "react";
import { Text } from "react-native";

import ForgotPassword from "../../app/forgot-password";
import LogIn from "../../app/login";
import Register from "../../app/register";
import Welcome from "../../app/welcome";
import {
  AuthProvider,
  type User,
  useAuth,
  useUser,
} from "../auth/AuthProvider";
import { challengeFor, makeVerifier } from "../auth/pkce";
import { refreshStore } from "../auth/refreshStore";
import { resetSession, startSession } from "../auth/session";
import { AppConfigProvider } from "../startup/StartGate";
import type { AppConfig } from "../startup/startup";
import { renderThemed } from "../test/render";

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
}));

// Node's hashing, to check the phone's PKCE against an independent SHA-256.
const { createHash } = jest.requireActual<{
  createHash: (algorithm: "sha256") => {
    update: (text: string) => { digest: (encoding: "base64url") => string };
  };
}>("crypto");

const openBrowser = jest.mocked(WebBrowser.openAuthSessionAsync);

const USER: User = {
  id: "u1",
  email: "sam@example.com",
  name: "Sam Lee",
  onboarding_completed: false,
  is_demo: false,
  created_at: "2026-12-19T10:00:00Z",
  demo_ends_at: null,
};

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "x-request-id": "test" },
  });
}

const signedInAnswer = (user = USER) =>
  json(200, {
    access_token: "access-1",
    refresh_token: "refresh-1",
    access_expires_in: 900,
    token_type: "bearer",
    user,
  });

/** The network: answers by path, and remembers what was sent. */
function network(answers: Record<string, () => Response>) {
  const sent: { path: string; body: unknown; headers: Headers }[] = [];
  const fetch = jest.fn(async (request: Request) => {
    const path = request.url.replace(/^https?:\/\/[^/]+/, "").split("?")[0];
    const text = await request.text();
    sent.push({
      path,
      body: text ? JSON.parse(text) : null,
      headers: request.headers,
    });
    const answer = answers[path];
    if (!answer) throw new Error(`No answer for ${path}`);
    return answer();
  });
  globalThis.fetch = fetch as unknown as typeof globalThis.fetch;
  return { fetch, sent };
}

function config(google: boolean): AppConfig {
  const platform = { min_version: null, latest_version: null, store_url: null };
  return {
    platforms: { android: platform, ios: platform },
    features: { google, stylist: true, email: true },
    message: null,
  };
}

/** Shows the sign-in state, so tests can see the app move on. */
function Status() {
  const { state } = useAuth();
  return <Text testID="status">{state.status}</Text>;
}

async function renderSignedOut(ui: ReactElement, google = true) {
  await renderThemed(
    <AppConfigProvider value={config(google)}>
      <AuthProvider>
        <Status />
        {ui}
      </AuthProvider>
    </AppConfigProvider>,
  );
  await waitFor(() =>
    expect(screen.getByTestId("status")).toHaveTextContent("signed-out"),
  );
}

const status = () => screen.getByTestId("status");

beforeEach(async () => {
  resetSession();
  await refreshStore.clear();
  jest.clearAllMocks();
});

test("the challenge is base64url(SHA-256(verifier)) of a verifier RFC 7636 accepts", async () => {
  const verifier = makeVerifier();

  expect(verifier).toMatch(/^[A-Za-z0-9\-._~]{64}$/);
  expect(makeVerifier()).not.toBe(verifier);
  expect(await challengeFor(verifier)).toBe(
    createHash("sha256").update(verifier).digest("base64url"),
  );
});

test("log in asks for both fields before sending anything", async () => {
  const { fetch } = network({});
  await renderSignedOut(<LogIn />);

  await fireEvent.press(screen.getByRole("button", { name: "Log in" }));

  expect(screen.getByText("Enter your email address.")).toBeOnTheScreen();
  expect(screen.getByText("Enter your password.")).toBeOnTheScreen();
  expect(fetch).not.toHaveBeenCalled();
});

test("log in shows the API's message when the details don't match", async () => {
  const message =
    "That email and password don't match an account. Check them and try again.";
  network({
    "/api/v1/auth/app/login": () =>
      json(401, { error: { code: "invalid_credentials", message } }),
  });
  await renderSignedOut(<LogIn />);

  await fireEvent.changeText(screen.getByLabelText("Email"), "sam@example.com");
  await fireEvent.changeText(screen.getByLabelText("Password"), "wrong one");
  await fireEvent.press(screen.getByRole("button", { name: "Log in" }));

  expect(await screen.findByText(message)).toBeOnTheScreen();
  expect(status()).toHaveTextContent("signed-out");
  expect(await refreshStore.get()).toBeNull();
});

test("logging in names this phone, keeps the sign-in, and moves on", async () => {
  const { sent } = network({
    "/api/v1/auth/app/login": () => signedInAnswer(),
  });
  await renderSignedOut(<LogIn />);

  await fireEvent.changeText(
    screen.getByLabelText("Email"),
    "  sam@example.com ",
  );
  await fireEvent.changeText(
    screen.getByLabelText("Password"),
    "correct horse battery staple",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Log in" }));

  await waitFor(() => expect(status()).toHaveTextContent("signed-in"));
  expect(sent[0].body).toEqual({
    email: "sam@example.com",
    password: "correct horse battery staple",
    device: { platform: "ios", model: "Pixel 9", app_version: "0.0.0" },
  });
  expect(sent[0].headers.get("X-Requested-With")).toBe("fetch");
  expect(await refreshStore.get()).toBe("refresh-1");
});

test("a dropped connection says so instead of failing silently", async () => {
  globalThis.fetch = jest.fn(async () => {
    throw new TypeError("Network request failed");
  }) as unknown as typeof globalThis.fetch;
  await renderSignedOut(<LogIn />);

  await fireEvent.changeText(screen.getByLabelText("Email"), "sam@example.com");
  await fireEvent.changeText(screen.getByLabelText("Password"), "a password");
  await fireEvent.press(screen.getByRole("button", { name: "Log in" }));

  expect(
    await screen.findByText(
      "Can't reach WearWise. Check your connection and try again.",
    ),
  ).toBeOnTheScreen();
});

test("create account checks the password length before sending", async () => {
  const { fetch } = network({});
  await renderSignedOut(<Register />);

  await fireEvent.changeText(screen.getByLabelText("Email"), "sam@example.com");
  await fireEvent.changeText(screen.getByLabelText("Password"), "too short");
  await fireEvent.press(screen.getByRole("button", { name: "Create account" }));

  expect(screen.getByText("Use at least 12 characters.")).toBeOnTheScreen();
  expect(fetch).not.toHaveBeenCalled();
});

test("create account shows the API's problem under its field", async () => {
  const taken = "There's already an account with that email. Log in instead.";
  network({
    "/api/v1/auth/app/register": () =>
      json(409, {
        error: {
          code: "email_taken",
          message: "Check the form.",
          fields: { email: taken },
        },
      }),
  });
  await renderSignedOut(<Register />);

  await fireEvent.changeText(screen.getByLabelText("Email"), "sam@example.com");
  await fireEvent.changeText(
    screen.getByLabelText("Password"),
    "a long enough sentence",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Create account" }));

  expect(await screen.findByText(taken)).toBeOnTheScreen();
  expect(screen.queryByText("Check the form.")).toBeNull();
});

test("creating an account sends no name when it's left empty, and signs in", async () => {
  const { sent } = network({
    "/api/v1/auth/app/register": () => signedInAnswer({ ...USER, name: null }),
  });
  await renderSignedOut(<Register />);

  await fireEvent.changeText(screen.getByLabelText("Email"), "sam@example.com");
  await fireEvent.changeText(
    screen.getByLabelText("Password"),
    "a long enough sentence",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Create account" }));

  await waitFor(() => expect(status()).toHaveTextContent("signed-in"));
  expect(sent[0].body).toMatchObject({ name: null, email: "sam@example.com" });
});

test("the demo starts the wardrobe that was picked", async () => {
  const { sent } = network({
    "/api/v1/auth/app/demo": () => signedInAnswer({ ...USER, is_demo: true }),
  });
  await renderSignedOut(<Welcome />);

  await fireEvent.press(
    screen.getByRole("button", { name: "A womenswear wardrobe" }),
  );

  await waitFor(() => expect(status()).toHaveTextContent("signed-in"));
  expect(sent[0].body).toMatchObject({ section: "womenswear" });
});

test("a demo that can't start says why", async () => {
  const message = "Too many demos from here today. Try again tomorrow.";
  network({
    "/api/v1/auth/app/demo": () =>
      json(429, { error: { code: "rate_limited", message } }),
  });
  await renderSignedOut(<Welcome />);

  await fireEvent.press(
    screen.getByRole("button", { name: "A menswear wardrobe" }),
  );

  expect(await screen.findByText(message)).toBeOnTheScreen();
  expect(status()).toHaveTextContent("signed-out");
});

test("the privacy page opens before there's an account", async () => {
  network({});
  jest.mocked(WebBrowser.openBrowserAsync).mockResolvedValue({
    type: "opened" as WebBrowser.WebBrowserResultType,
  });
  await renderSignedOut(<Welcome />);

  await fireEvent.press(screen.getByRole("button", { name: "Privacy" }));

  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(
    "https://wearwiseweb.me/privacy",
  );
});

test("forgot password confirms without saying whether the account exists", async () => {
  const { sent } = network({
    "/api/v1/auth/password-reset": () => new Response(null, { status: 202 }),
  });
  await renderSignedOut(<ForgotPassword />);

  await fireEvent.press(screen.getByRole("button", { name: "Send the link" }));
  expect(screen.getByText("Enter your email address.")).toBeOnTheScreen();

  await fireEvent.changeText(screen.getByLabelText("Email"), "sam@example.com");
  await fireEvent.press(screen.getByRole("button", { name: "Send the link" }));

  expect(
    await screen.findByText(/a link to set a new password is on its way/),
  ).toBeOnTheScreen();
  expect(sent).toHaveLength(1);
  expect(sent[0].body).toEqual({ email: "sam@example.com" });
});

test("Google is offered only when the API says it works", async () => {
  network({});
  await renderSignedOut(<LogIn />, false);

  expect(
    screen.queryByRole("button", { name: "Continue with Google" }),
  ).toBeNull();
});

test("Google sign-in proves the code is this phone's and signs in", async () => {
  let challenge = "";
  openBrowser.mockImplementation(async (url: string, returnUrl) => {
    const query = new URLSearchParams(url.split("?")[1]);
    expect(
      url.startsWith("https://wearwiseweb.me/api/v1/auth/google/start?"),
    ).toBe(true);
    expect(query.get("client")).toBe("app");
    expect(query.get("return")).toBe(returnUrl);
    challenge = query.get("challenge") ?? "";
    return { type: "success", url: `${returnUrl}?code=one-time-code` };
  });
  const { sent } = network({
    "/api/v1/auth/app/google/exchange": () => signedInAnswer(),
  });
  await renderSignedOut(<LogIn />);

  await fireEvent.press(
    screen.getByRole("button", { name: "Continue with Google" }),
  );

  await waitFor(() => expect(status()).toHaveTextContent("signed-in"));
  const body = sent[0].body as { code: string; verifier: string };
  expect(body.code).toBe("one-time-code");
  expect(createHash("sha256").update(body.verifier).digest("base64url")).toBe(
    challenge,
  );
});

test("a Google problem is explained in the website's words", async () => {
  openBrowser.mockImplementation(async (_url: string, returnUrl) => ({
    type: "success",
    url: `${returnUrl}?error=google_email_unverified`,
  }));
  const { fetch } = network({});
  await renderSignedOut(<LogIn />);

  await fireEvent.press(
    screen.getByRole("button", { name: "Continue with Google" }),
  );

  expect(
    await screen.findByText(/Google hasn't confirmed that email address/),
  ).toBeOnTheScreen();
  expect(fetch).not.toHaveBeenCalled();
});

test("closing the Google browser leaves things as they were, quietly", async () => {
  openBrowser.mockResolvedValue({
    type: "cancel" as WebBrowser.WebBrowserResultType,
  });
  const { fetch } = network({});
  await renderSignedOut(<LogIn />);

  await fireEvent.press(
    screen.getByRole("button", { name: "Continue with Google" }),
  );

  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Continue with Google" }),
    ).not.toBeDisabled(),
  );
  expect(screen.queryByRole("alert")).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  expect(status()).toHaveTextContent("signed-out");
});

/** Who is signed in, with Log out: what these tests need from Home. */
function SignedIn() {
  const user = useUser();
  const { logOut } = useAuth();
  return (
    <>
      <Text>Hello, {user.name}</Text>
      <Text>Signed in as {user.email}</Text>
      <Text accessibilityRole="button" onPress={() => void logOut()}>
        Log out
      </Text>
    </>
  );
}

async function renderStored(ui: ReactElement = <SignedIn />) {
  await startSession({ access_token: "access-0", refresh_token: "refresh-0" });
  // The app starts afresh: the token in memory is gone, the stored one stays.
  resetSession();
  await renderThemed(
    <AppConfigProvider value={config(true)}>
      <AuthProvider>
        <Status />
        <Gate>{ui}</Gate>
      </AuthProvider>
    </AppConfigProvider>,
  );
}

/** Stands in for the router's guard: the signed-in screen only when signed in. */
function Gate({ children }: { children: ReactElement }) {
  const { state } = useAuth();
  return state.status === "signed-in" ? children : null;
}

test("a stored sign-in is picked up when the app starts", async () => {
  network({
    "/api/v1/auth/app/refresh": () =>
      json(200, {
        access_token: "access-2",
        refresh_token: "refresh-2",
        access_expires_in: 900,
        token_type: "bearer",
      }),
    "/api/v1/auth/me": () =>
      json(401, { error: { code: "not_authenticated", message: "Log in." } }),
  });
  // The first /me goes without a token, renews, then is asked again with one.
  let asked = 0;
  const fetch = globalThis.fetch as jest.Mock;
  const inner = fetch.getMockImplementation()!;
  fetch.mockImplementation(async (request: Request) =>
    request.url.endsWith("/api/v1/auth/me") && asked++ > 0
      ? json(200, USER)
      : inner(request),
  );

  await renderStored();

  expect(await screen.findByText("Hello, Sam Lee")).toBeOnTheScreen();
  expect(screen.getByText("Signed in as sam@example.com")).toBeOnTheScreen();
  expect(await refreshStore.get()).toBe("refresh-2");
});

test("a server fault while checking the stored sign-in offers Try again, not the sign-in screens", async () => {
  network({
    "/api/v1/auth/me": () =>
      json(500, { error: { code: "internal", message: "Something broke." } }),
  });

  await renderStored();

  await waitFor(() => expect(status()).toHaveTextContent("unreachable"));
  // Still signed in on this phone: nothing was thrown away.
  expect(await refreshStore.get()).toBe("refresh-0");
});

test("log out signs this phone out on the API and forgets the sign-in", async () => {
  const { sent } = network({
    "/api/v1/auth/app/refresh": () =>
      json(200, {
        access_token: "access-2",
        refresh_token: "refresh-2",
        access_expires_in: 900,
        token_type: "bearer",
      }),
    "/api/v1/auth/me": () => json(200, { ...USER, is_demo: true }),
    "/api/v1/auth/app/logout": () => new Response(null, { status: 204 }),
  });
  await renderStored();
  expect(await screen.findByText("Hello, Sam Lee")).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole("button", { name: "Log out" }));

  await waitFor(() => expect(status()).toHaveTextContent("signed-out"));
  const logout = sent.find((s) => s.path === "/api/v1/auth/app/logout");
  expect(logout?.body).toEqual({ refresh_token: "refresh-0" });
  expect(await refreshStore.get()).toBeNull();
});

test("pressing Go twice on the keyboard logs in once", async () => {
  let answer: (response: Response) => void = () => undefined;
  const { fetch } = network({});
  fetch.mockImplementation(
    () => new Promise<Response>((resolve) => (answer = resolve)),
  );
  await renderSignedOut(<LogIn />);

  await fireEvent.changeText(screen.getByLabelText("Email"), "sam@example.com");
  await fireEvent.changeText(screen.getByLabelText("Password"), "a password");
  await fireEvent(screen.getByLabelText("Password"), "submitEditing");
  await fireEvent(screen.getByLabelText("Password"), "submitEditing");
  answer(signedInAnswer());

  await waitFor(() => expect(status()).toHaveTextContent("signed-in"));
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("Google waits while the email log-in is on its way, instead of replacing it", async () => {
  let answer: (response: Response) => void = () => undefined;
  const { fetch } = network({});
  fetch.mockImplementation(
    () => new Promise<Response>((resolve) => (answer = resolve)),
  );
  await renderSignedOut(<LogIn />);

  await fireEvent.changeText(screen.getByLabelText("Email"), "sam@example.com");
  await fireEvent.changeText(screen.getByLabelText("Password"), "a password");
  await fireEvent.press(screen.getByRole("button", { name: "Log in" }));
  await fireEvent.press(
    screen.getByRole("button", { name: "Continue with Google" }),
  );

  expect(
    await screen.findByText("Already signing in. Wait a moment."),
  ).toBeOnTheScreen();
  expect(openBrowser).not.toHaveBeenCalled();
  answer(signedInAnswer());
  await waitFor(() => expect(status()).toHaveTextContent("signed-in"));
});

test("a Google code the API refuses is explained", async () => {
  const message = "That sign-in link has expired. Try again.";
  openBrowser.mockImplementation(async (_url: string, returnUrl) => ({
    type: "success",
    url: `${returnUrl}?code=used-code`,
  }));
  network({
    "/api/v1/auth/app/google/exchange": () =>
      json(401, { error: { code: "google_code_invalid", message } }),
  });
  await renderSignedOut(<LogIn />);

  await fireEvent.press(
    screen.getByRole("button", { name: "Continue with Google" }),
  );

  expect(await screen.findByText(message)).toBeOnTheScreen();
  expect(status()).toHaveTextContent("signed-out");
});

test("if the phone can't keep the sign-in, it says so and signs that session out on the API", async () => {
  jest
    .mocked(SecureStore.setItemAsync)
    .mockRejectedValueOnce(new Error("Keychain locked"));
  const { sent } = network({
    "/api/v1/auth/app/login": () => signedInAnswer(),
    "/api/v1/auth/app/logout": () => new Response(null, { status: 204 }),
  });
  await renderSignedOut(<LogIn />);

  await fireEvent.changeText(screen.getByLabelText("Email"), "sam@example.com");
  await fireEvent.changeText(screen.getByLabelText("Password"), "a password");
  await fireEvent.press(screen.getByRole("button", { name: "Log in" }));

  expect(
    await screen.findByText(
      "Your phone couldn't keep you signed in. Unlock it, then try again.",
    ),
  ).toBeOnTheScreen();
  expect(status()).toHaveTextContent("signed-out");
  await waitFor(() =>
    expect(
      sent.find((s) => s.path === "/api/v1/auth/app/logout")?.body,
    ).toEqual({ refresh_token: "refresh-1" }),
  );
});

test("log out without a connection still forgets the sign-in, at once", async () => {
  const { fetch } = network({
    "/api/v1/auth/app/refresh": () =>
      json(200, {
        access_token: "access-2",
        refresh_token: "refresh-2",
        access_expires_in: 900,
        token_type: "bearer",
      }),
    "/api/v1/auth/me": () => json(200, USER),
  });
  await renderStored();
  expect(await screen.findByText("Hello, Sam Lee")).toBeOnTheScreen();
  // From here the network never answers.
  fetch.mockImplementation(() => new Promise<Response>(() => undefined));

  await fireEvent.press(screen.getByRole("button", { name: "Log out" }));

  await waitFor(() => expect(status()).toHaveTextContent("signed-out"));
  expect(await refreshStore.get()).toBeNull();
});
