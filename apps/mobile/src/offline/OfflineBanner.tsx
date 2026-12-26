import CloudOff from "lucide-react-native/icons/cloud-off";
import { type ReactNode, useEffect, useState } from "react";
import { View } from "react-native";
import {
  SafeAreaInsetsContext,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { AppText } from "../components";
import { useTheme } from "../theme";
import { isReachable, useReachable } from "./connection";

// One lost request is checked again after three seconds; only a longer loss is worth saying.
const SAY_AFTER_MS = 4_000;

type Props = {
  children: ReactNode;
  /** Someone is signed in: signed out, there's nothing saved to speak of. */
  signedIn: boolean;
  /** Opened on the saved copy, and the API hasn't said who's signed in yet. */
  unconfirmed: boolean;
};

/** The app's screens, under a line saying so while WearWise can't be reached. */
export function WithOfflineBanner({ children, signedIn, unconfirmed }: Props) {
  const { colors, space } = useTheme();
  const insets = useSafeAreaInsets();
  const reachable = useReachable();
  // Opened without a connection, it says so from the start.
  const [longLost, setLongLost] = useState(() => !isReachable());
  useEffect(() => {
    const timer = setTimeout(
      () => setLongLost(!reachable),
      reachable ? 0 : SAY_AFTER_MS,
    );
    return () => clearTimeout(timer);
  }, [reachable]);

  const lost = signedIn && (longLost || unconfirmed);

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      {lost && (
        <View
          accessible
          accessibilityRole="text"
          accessibilityLiveRegion="polite"
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: space[1],
            paddingTop: insets.top + space[1],
            paddingBottom: space[1],
            paddingHorizontal: space[4],
            backgroundColor: colors.tile,
          }}
        >
          <CloudOff size={20} color={colors["ink-soft"]} />
          <AppText variant="small" style={{ flex: 1 }}>
            Can&apos;t reach WearWise. You&apos;re seeing what was last saved on
            this phone; changes need a connection.
          </AppText>
        </View>
      )}
      {/* The line already clears the clock, so the screens below it needn't. */}
      <SafeAreaInsetsContext.Provider
        value={lost ? { ...insets, top: 0 } : insets}
      >
        <View style={{ flex: 1 }}>{children}</View>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
}
