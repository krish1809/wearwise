import { useEffect, useState } from "react";
import { AppState, Linking, Switch, View } from "react-native";

import { Alert, AppText, Button, Card, Select, toast } from "../components";
import { askToNotify, mayNotify } from "../reminders/phone";
import type { Kind } from "../reminders/reminders";
import {
  anyOn,
  changeReminder,
  useReminderSettings,
} from "../reminders/settings";
import { useTheme } from "../theme";

const REMINDERS: { kind: Kind; title: string; about: string }[] = [
  {
    kind: "outfit",
    title: "Today's outfit",
    about: "What you've planned to wear, on days that have a plan.",
  },
  {
    kind: "wait",
    title: "Still want it?",
    about: "On the day you chose, for things you're sleeping on in Shopping.",
  },
  {
    kind: "plan",
    title: "Plan your week",
    about: "Every Sunday.",
  },
];

// Every half hour from 5 am to 10 pm.
const TIMES = Array.from({ length: 35 }, (_, n) => {
  const hour = 5 + Math.floor(n / 2);
  const minute = n % 2 === 0 ? "00" : "30";
  return {
    value: `${String(hour).padStart(2, "0")}:${minute}`,
    label: `${hour % 12 || 12}:${minute} ${hour < 12 ? "am" : "pm"}`,
  };
});

/** The phone's reminders. Only the apps have these: the phone itself shows them. */
export function Reminders() {
  const { colors, space } = useTheme();
  const settings = useReminderSettings();
  const [allowed, setAllowed] = useState(true);

  // It can be changed in the phone's settings while the app is in the background.
  useEffect(() => {
    const look = () => void mayNotify().then(setAllowed, () => {});
    look();
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") look();
    });
    return () => listener.remove();
  }, []);

  async function turn(kind: Kind, on: boolean) {
    try {
      if (on) {
        const may = await askToNotify();
        setAllowed(may);
      }
      changeReminder(kind, { on });
    } catch {
      toast.error("Couldn't change this. Try again.");
    }
  }

  return (
    <Card style={{ gap: space[3] }}>
      <View style={{ gap: space[0] }}>
        <AppText variant="title" accessibilityRole="header">
          Reminders
        </AppText>
        <AppText color="ink-soft">
          Shown by this phone, around the time you choose, from what WearWise
          knew when you last opened it. Logging out turns them off.
        </AppText>
      </View>
      {!allowed && anyOn(settings) && (
        <View style={{ gap: space[2], alignItems: "flex-start" }}>
          <Alert>
            This phone isn&apos;t letting WearWise show notifications, so
            reminders won&apos;t appear.
          </Alert>
          <Button
            label="Open the phone's settings"
            variant="secondary"
            onPress={() => void Linking.openSettings()}
          />
        </View>
      )}
      {REMINDERS.map(({ kind, title, about }) => {
        const { on, time } = settings[kind];
        return (
          <View key={kind} style={{ gap: space[1] }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: space[2],
              }}
            >
              <View style={{ flex: 1 }}>
                <AppText variant="label">{title}</AppText>
                <AppText variant="small" color="ink-soft">
                  {about}
                </AppText>
              </View>
              <Switch
                value={on}
                onValueChange={(next) => void turn(kind, next)}
                accessibilityLabel={`${title} reminder`}
                trackColor={{ true: colors.denim, false: colors.line }}
              />
            </View>
            {on && (
              <Select
                label="Time"
                accessibilityLabel={`Time for ${title}`}
                options={TIMES}
                value={time}
                onChange={(next) => changeReminder(kind, { time: next })}
              />
            )}
          </View>
        );
      })}
    </Card>
  );
}
