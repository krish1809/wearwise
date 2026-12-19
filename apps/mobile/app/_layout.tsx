import { SplashScreen, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { Toaster } from "../src/components";
import { StartGate } from "../src/startup/StartGate";
import { ThemeProvider, useAppFonts, useTheme } from "../src/theme";

// The splash screen stays up until the fonts are ready, so text never jumps between typefaces.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const ready = useAppFonts();
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <Screens />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

function Screens() {
  const { scheme, colors } = useTheme();
  return (
    <>
      {/* Nothing opens until the API is awake and this version still works with it. */}
      <StartGate>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.paper },
          }}
        />
      </StartGate>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <Toaster />
    </>
  );
}
