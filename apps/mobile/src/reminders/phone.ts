/** The phone's own notifications. It shows them itself, so nothing is sent from a server. */
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { Platform } from "react-native";

import { onSignedOut } from "../auth/session";
import type { Kind, Reminder } from "./reminders";
import { forgetReminders } from "./settings";

const CHANNEL = "reminders";

// Also while the app is open; otherwise the phone would drop it.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

// One change at a time, in order: logging out mustn't be overtaken by an earlier change.
let queue: Promise<void> = Promise.resolve();
function inTurn(work: () => Promise<void>): Promise<void> {
  queue = queue.then(work).catch(() => {
    // The app works the same without reminders; the next change tries again.
    last.clear();
  });
  return queue;
}

const last = new Map<Kind, string>();

function trigger(
  when: Reminder["when"],
): Notifications.SchedulableNotificationTriggerInput {
  return "at" in when
    ? {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: when.at,
        channelId: CHANNEL,
      }
    : {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        ...when,
        channelId: CHANNEL,
      };
}

/** Makes one kind's waiting reminders exactly these. */
export function setReminders(kind: Kind, reminders: Reminder[]): Promise<void> {
  return inTurn(async () => {
    const wanted = JSON.stringify(reminders);
    if (last.get(kind) === wanted) return;
    const waiting = await Notifications.getAllScheduledNotificationsAsync();
    for (const { identifier } of waiting)
      if (
        identifier.startsWith(`${kind}:`) &&
        !reminders.some(({ id }) => id === identifier)
      )
        await Notifications.cancelScheduledNotificationAsync(identifier);
    // One with the same name is replaced.
    for (const { id, title, body, when } of reminders)
      await Notifications.scheduleNotificationAsync({
        identifier: id,
        content: { title, body },
        trigger: trigger(when),
      });
    last.set(kind, wanted);
  });
}

/** Whether the phone lets WearWise show notifications. */
export async function mayNotify(): Promise<boolean> {
  return (await Notifications.getPermissionsAsync()).granted;
}

/** Asks, the first time. After a no, only the phone's settings can change it. */
export async function askToNotify(): Promise<boolean> {
  // Android asks only once there's a channel to show them in.
  if (Platform.OS === "android")
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: "Reminders",
      importance: AndroidImportance.DEFAULT,
    });
  if (await mayNotify()) return true;
  return (
    await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowBadge: false, allowSound: false },
    })
  ).granted;
}

/** Logging out removes them all, shown ones too: they say what someone wears. */
export function startReminders(): () => void {
  return onSignedOut(() => {
    forgetReminders();
    void inTurn(async () => {
      last.clear();
      await Notifications.cancelAllScheduledNotificationsAsync();
      await Notifications.dismissAllNotificationsAsync();
    });
  });
}

startReminders();
