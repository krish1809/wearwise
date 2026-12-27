import {
  clearLastNotificationResponse,
  useLastNotificationResponse,
} from "expo-notifications";
import { useEffect } from "react";

import { useWearLogsOn, useWeek } from "../home/today";
import { useToday } from "../lib/useToday";
import { openWhenReady } from "../share/opening";
import { useCandidates } from "../shopping/shopping";
import { WAITING } from "../shopping/WaitPicker";
import { setReminders } from "./phone";
import {
  outfitReminders,
  pageFor,
  planReminders,
  waitReminders,
} from "./reminders";
import { useReminderSettings } from "./settings";

/**
 * Keeps the phone's reminders right while someone is signed in, and opens the page of one that's
 * tapped. What isn't known yet leaves the reminders already waiting as they are.
 */
export function useReminders(): void {
  const { outfit, wait, plan } = useReminderSettings();
  const today = useToday();
  // Home asks for these two as well, so they're asked only once.
  const week = useWeek(today).data;
  const worn = useWearLogsOn(today);
  const candidates = useCandidates(wait.on).data?.candidates;

  useEffect(() => {
    if (!outfit.on) void setReminders("outfit", []);
    else if (week && !worn.isPending)
      void setReminders(
        "outfit",
        outfitReminders(week, worn.data, outfit.time, new Date()),
      );
  }, [outfit.on, outfit.time, week, worn.isPending, worn.data]);

  useEffect(() => {
    if (!wait.on) void setReminders("wait", []);
    else if (candidates)
      void setReminders(
        "wait",
        waitReminders(candidates, WAITING, wait.time, new Date()),
      );
  }, [wait.on, wait.time, candidates]);

  useEffect(() => {
    void setReminders("plan", plan.on ? planReminders(plan.time) : []);
  }, [plan.on, plan.time]);

  const tapped = useLastNotificationResponse()?.notification.request.identifier;
  useEffect(() => {
    if (!tapped) return;
    // Handled once: opening the app again later mustn't bring it back.
    clearLastNotificationResponse();
    const page = pageFor(tapped);
    if (page) openWhenReady(page);
  }, [tapped]);
}
