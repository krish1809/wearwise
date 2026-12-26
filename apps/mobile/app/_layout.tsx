import { QueryClientProvider } from "@tanstack/react-query";
import { SplashScreen } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { queryClient } from "../src/api/query";
import { AuthGate } from "../src/auth/AuthGate";
import { AuthProvider } from "../src/auth/AuthProvider";
import { Toaster } from "../src/components";
import { StartGate } from "../src/startup/StartGate";
import { ThemeProvider, useAppFonts, useTheme } from "../src/theme";
import "../src/widget/feed";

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
  const { scheme } = useTheme();
  return (
    <>
      {/* Nothing opens until the API is awake and this version still works with it. */}
      <StartGate>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <AuthGate />
          </AuthProvider>
        </QueryClientProvider>
      </StartGate>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <Toaster />
    </>
  );
}
