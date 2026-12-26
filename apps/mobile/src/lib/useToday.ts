import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";

import { todayIso } from "./dates";

/**
 * Today, kept right on a tab that stays open for days: looked at again on each visit, and when
 * the app comes back from the background.
 */
export function useToday(): string {
  const [today, setToday] = useState(() => todayIso());
  useFocusEffect(useCallback(() => setToday(todayIso()), []));
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") setToday(todayIso());
    });
    return () => listener.remove();
  }, []);
  return today;
}
