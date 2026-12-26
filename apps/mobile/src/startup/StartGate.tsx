import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { ActivityIndicator, Linking, View } from "react-native";

import { createAppFetch } from "../api/client";
import { APP_VERSION, PLATFORM } from "../api/config";
import { hasStoredSession, type Send } from "../auth/session";
import { AppText, Button, ErrorState } from "../components";
import {
  isReachable,
  noteLost,
  noteReached,
  onReachedAgain,
  useReachable,
} from "../offline/connection";
import { rememberConfig, restoreSaved } from "../offline/saved";
import { useTheme } from "../theme";
import {
  type AppConfig,
  fetchConfig,
  isOlder,
  pause,
  SLOW_MS,
  waitForApi,
  type WaitOptions,
} from "./startup";

type Phase =
  | { kind: "starting" }
  | { kind: "waking" }
  | { kind: "unreachable" }
  | { kind: "update"; storeUrl: string | null }
  // `saved`: opened with what's on the phone, and this version isn't checked yet.
  | { kind: "ready"; config: AppConfig; saved: boolean };

const ConfigContext = createContext<AppConfig | null>(null);

/** For tests of screens below the gate: gives them the API's settings directly. */
export const AppConfigProvider = ConfigContext.Provider;

/** The API's settings for this app: which features are on. Only inside StartGate. */
export function useAppConfig(): AppConfig {
  const config = useContext(ConfigContext);
  if (!config) throw new Error("useAppConfig needs a StartGate above it");
  return config;
}

/** Where the API's answer leads: into the app, or to an update when this version is too old. */
function checked(config: AppConfig): Phase {
  const platform = config.platforms[PLATFORM];
  if (platform.min_version && isOlder(APP_VERSION, platform.min_version))
    return { kind: "update", storeUrl: platform.store_url };
  rememberConfig(config);
  return { kind: "ready", config, saved: false };
}

// While the app is open without a connection it asks again after 3 seconds, then up to every 30.
const RETRY_FIRST_MS = 3_000;
const STEADY_MS = 60_000;
const RETRY = { limitMs: Infinity, maxDelayMs: 30_000 };

type Props = {
  children: ReactNode;
  /** For tests: the network, and how the wait for a sleeping server passes time. */
  send?: Send;
  waitOptions?: WaitOptions;
};

const defaultSend = createAppFetch();

/**
 * Shows the app once the API is awake and this version still works with it. Until then: a
 * spinner, then "Waking WearWise up" if the server is asleep, "Couldn't reach WearWise" after
 * 90 seconds, or only "Update WearWise" when this version is below the minimum.
 *
 * Someone signed in with a saved copy on this phone doesn't wait: after four seconds, or at once
 * without a connection, the app opens on it, and this keeps asking until the API answers.
 */
export function StartGate({
  children,
  send = defaultSend,
  waitOptions,
}: Props) {
  const [phase, setPhase] = useState<Phase>({ kind: "starting" });
  const [attempt, setAttempt] = useState(0);

  // Read once per run, so a new options object on each render can't restart the check.
  const options = useRef(waitOptions);

  useEffect(() => {
    // Stops this run's requests and waiting when the gate goes away or "Try again" starts anew.
    const controller = new AbortController();
    const { signal } = controller;
    const show = (next: Phase) => {
      if (!signal.aborted) setPhase(next);
    };
    let opening: Promise<boolean> | null = null;
    const openSaved = async () => {
      if (!(await hasStoredSession()) || signal.aborted) return false;
      const config = restoreSaved();
      if (!config) return false;
      noteLost();
      show({ kind: "ready", config, saved: true });
      return true;
    };
    (async () => {
      let answered = false;
      const slow = setTimeout(async () => {
        opening = openSaved();
        if (!(await opening) && !answered) show({ kind: "waking" });
      }, SLOW_MS);
      let config = await fetchConfig(send, signal);
      answered = true;
      clearTimeout(slow);
      if (!config && !signal.aborted) {
        opening ??= openSaved();
        if (await opening) return;
        show({ kind: "waking" });
        if (await waitForApi(send, { ...options.current, signal }))
          config = await fetchConfig(send, signal);
      }
      if (!config) return show({ kind: "unreachable" });
      // Saved answers still being read mustn't open over this one.
      await opening;
      show(checked(config));
    })();
    return () => controller.abort();
  }, [attempt, send]);

  // Open without a connection: ask until WearWise answers.
  const reachable = useReachable();
  const open = phase.kind === "ready";
  const retry = useRef({ delay: RETRY_FIRST_MS, at: -Infinity });
  useEffect(() => {
    if (!open || reachable) return;
    const controller = new AbortController();
    const { signal } = controller;
    // Lost again soon after an answer: ask more slowly each time.
    const { now = Date.now, sleep = pause } = options.current ?? {};
    const last = retry.current;
    const delay =
      now() - last.at < STEADY_MS
        ? Math.min(last.delay * 1.5, RETRY.maxDelayMs)
        : RETRY_FIRST_MS;
    retry.current = { delay, at: now() };
    (async () => {
      await sleep(delay);
      if (await waitForApi(send, { ...options.current, ...RETRY, signal })) {
        retry.current.at = now();
        noteReached();
      }
    })();
    return () => controller.abort();
  }, [open, reachable, send]);

  // Opened on the saved copy: check this version as soon as WearWise answers.
  const unchecked = open && phase.saved;
  useEffect(() => {
    if (!unchecked) return;
    const controller = new AbortController();
    const { signal } = controller;
    let checking = false;
    const stop = onReachedAgain(async () => {
      if (checking) return;
      checking = true;
      const { sleep = pause } = options.current ?? {};
      let delay = RETRY_FIRST_MS;
      // An answer with a fault, or none in time, is asked for again; a lost one, once it's back.
      while (isReachable() && !signal.aborted) {
        const config = await fetchConfig(send, signal);
        if (signal.aborted) return;
        if (config) return setPhase(checked(config));
        await sleep(delay);
        delay = Math.min(delay * 1.5, RETRY.maxDelayMs);
      }
      checking = false;
    });
    return () => {
      stop();
      controller.abort();
    };
  }, [unchecked, send]);

  const tryAgain = useCallback(() => {
    setPhase({ kind: "starting" });
    setAttempt((n) => n + 1);
  }, []);

  switch (phase.kind) {
    case "ready":
      return (
        <ConfigContext.Provider value={phase.config}>
          {children}
        </ConfigContext.Provider>
      );
    case "starting":
      return <Waiting />;
    case "waking":
      return (
        <Waiting>
          <AppText variant="heading" accessibilityRole="header">
            Waking WearWise up
          </AppText>
          <AppText color="ink-soft" style={{ textAlign: "center" }}>
            WearWise runs on a free server that sleeps when nobody&apos;s using
            it. It&apos;s starting now, which can take up to a minute.
          </AppText>
        </Waiting>
      );
    case "unreachable":
      return (
        <Screen>
          <ErrorState
            title="Couldn't reach WearWise"
            message="Check your connection, then try again."
            action={
              <Button
                label="Try again"
                variant="secondary"
                onPress={tryAgain}
              />
            }
          />
        </Screen>
      );
    case "update":
      return <UpdateScreen storeUrl={phase.storeUrl} />;
  }
}

export function Screen({ children }: { children: ReactNode }) {
  const { colors, space } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        justifyContent: "center",
        gap: space[2],
        padding: space[4],
        backgroundColor: colors.paper,
      }}
    >
      {children}
    </View>
  );
}

export function Waiting({ children }: { children?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <Screen>
      <View style={{ alignItems: "center", gap: 8 }}>
        <ActivityIndicator color={colors.denim} accessibilityLabel="Loading" />
        {children}
      </View>
    </Screen>
  );
}

function UpdateScreen({ storeUrl }: { storeUrl: string | null }) {
  return (
    <Screen>
      <AppText variant="heading" accessibilityRole="header">
        Update WearWise
      </AppText>
      <AppText color="ink-soft">
        This version is too old to work with WearWise now. The new one keeps
        everything you&apos;ve saved.
        {storeUrl ? "" : " Get it from the place you installed WearWise from."}
      </AppText>
      {storeUrl && (
        <Button
          label="Update WearWise"
          onPress={() => Linking.openURL(storeUrl)}
        />
      )}
    </Screen>
  );
}
