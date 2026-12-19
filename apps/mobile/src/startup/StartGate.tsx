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
import type { Send } from "../auth/session";
import { AppText, Button, ErrorState } from "../components";
import { useTheme } from "../theme";
import {
  type AppConfig,
  fetchConfig,
  isOlder,
  SLOW_MS,
  waitForApi,
  type WaitOptions,
} from "./startup";

type Phase =
  | { kind: "starting" }
  | { kind: "waking" }
  | { kind: "unreachable" }
  | { kind: "update"; storeUrl: string | null }
  | { kind: "ready"; config: AppConfig };

const ConfigContext = createContext<AppConfig | null>(null);

/** For tests of screens below the gate: gives them the API's settings directly. */
export const AppConfigProvider = ConfigContext.Provider;

/** The API's settings for this app: which features are on. Only inside StartGate. */
export function useAppConfig(): AppConfig {
  const config = useContext(ConfigContext);
  if (!config) throw new Error("useAppConfig needs a StartGate above it");
  return config;
}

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
    (async () => {
      const slow = setTimeout(() => show({ kind: "waking" }), SLOW_MS);
      let config = await fetchConfig(send, signal);
      clearTimeout(slow);
      if (!config && !signal.aborted) {
        show({ kind: "waking" });
        if (await waitForApi(send, { ...options.current, signal }))
          config = await fetchConfig(send, signal);
      }
      if (!config) return show({ kind: "unreachable" });
      const platform = config.platforms[PLATFORM];
      if (platform.min_version && isOlder(APP_VERSION, platform.min_version))
        return show({ kind: "update", storeUrl: platform.store_url });
      show({ kind: "ready", config });
    })();
    return () => controller.abort();
  }, [attempt, send]);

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
