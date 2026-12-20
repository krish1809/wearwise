import { useState } from "react";
import { View } from "react-native";

import { problemFrom } from "../api/errors";
import { AppText, Button, Card, Select, Skeleton, toast } from "../components";
import { useTheme } from "../theme";
import {
  type DigestSettings,
  useChangeDigestSettings,
  useDigestSettings,
  WEEKDAYS,
} from "./account";

/** The weekly email, as the website's: off until turned on and the address confirmed. */
export function WeeklyEmail({ isDemo }: { isDemo: boolean }) {
  const { space } = useTheme();
  const settings = useDigestSettings();
  return (
    <Card style={{ gap: space[3] }}>
      <View style={{ gap: space[0] }}>
        <AppText variant="title" accessibilityRole="header">
          Weekly email
        </AppText>
        <AppText color="ink-soft">
          Once a week, up to three picks worth a look, from what&apos;s in
          fashion and what you already own, with where to find them. Off until
          you turn it on.
        </AppText>
      </View>
      {isDemo ? (
        <AppText>
          A demo account can&apos;t get email. Make your own account to turn it
          on.
        </AppText>
      ) : settings.data === undefined ? (
        settings.isError ? (
          <AppText>Couldn&apos;t load this. Try again later.</AppText>
        ) : (
          <Skeleton height={44} />
        )
      ) : (
        <Controls found={settings.data} />
      )}
    </Card>
  );
}

function Controls({ found }: { found: DigestSettings }) {
  const { space } = useTheme();
  const change = useChangeDigestSettings();
  const [weekday, setWeekday] = useState(found.weekday);

  function apply(
    next: Parameters<typeof change.mutate>[0],
    done: (after: DigestSettings) => string,
  ) {
    if (change.isPending) return;
    change.mutate(next, {
      onSuccess: (after) => toast.success(done(after)),
      onError: (error) => {
        // Back to the day that's saved, so the picker never shows one that isn't.
        setWeekday(found.weekday);
        toast.error(problemFrom(error).message);
      },
    });
  }

  if (found.preview_only) {
    return (
      <AppText>
        For now the weekly email goes only to WearWise&apos;s owner, while its
        email is being set up. Your picks are on the website&apos;s Weekly picks
        page.
      </AppText>
    );
  }

  const dayPicker = (
    <Select
      label="Day"
      options={WEEKDAYS.map((name, n) => ({ value: String(n), label: name }))}
      value={String(weekday)}
      disabled={change.isPending}
      onChange={(value) => {
        const day = Number(value);
        setWeekday(day);
        if (found.on) {
          apply(
            { action: "day", weekday: day },
            () => `It'll come on ${WEEKDAYS[day]}s.`,
          );
        }
      }}
    />
  );

  if (found.on) {
    return (
      <View style={{ gap: space[3] }}>
        <AppText>
          On: every {WEEKDAYS[found.weekday]} morning, to {found.email}.
        </AppText>
        {dayPicker}
        <View style={{ alignItems: "flex-start" }}>
          <Button
            label="Turn it off"
            variant="secondary"
            disabled={change.isPending}
            onPress={() =>
              apply({ action: "off" }, () => "The weekly email is off.")
            }
          />
        </View>
      </View>
    );
  }

  return (
    <View style={{ gap: space[3] }}>
      {found.waiting_for_confirmation && (
        <AppText accessibilityLiveRegion="polite">
          A link is on its way to {found.email}. Follow it to turn the email on;
          it works for two days.
        </AppText>
      )}
      {dayPicker}
      <View style={{ alignItems: "flex-start" }}>
        <Button
          label={
            found.waiting_for_confirmation
              ? "Send the link again"
              : "Turn it on"
          }
          disabled={change.isPending}
          onPress={() =>
            apply({ action: "on", weekday }, (after) =>
              after.on
                ? `On: every ${WEEKDAYS[after.weekday]}.`
                : "Check your email for the link to turn it on.",
            )
          }
        />
      </View>
    </View>
  );
}
