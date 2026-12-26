import { Column, Spacer, Text } from "@expo/ui/jetpack-compose";
import {
  background,
  cornerRadius,
  fillMaxSize,
  height,
  openURL,
  paddingAll,
} from "@expo/ui/jetpack-compose/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

import { COLORS, NOTHING_KNOWN, type WidgetDay } from "./days";

type Props = { days: WidgetDay[]; empty: string; colors: typeof COLORS };

// Drawn outside the app, where only its props and Expo's own parts exist. Android draws it again
// every hour (plugins/withWidgetRefresh.js), so it picks the day itself.
function Today(props: Props, environment: WidgetEnvironment) {
  "widget";
  const now = new Date();
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  const day = props.days.find((one) => one.day === today);
  const colors =
    environment.colorScheme === "dark" ? props.colors.dark : props.colors.light;
  return (
    <Column
      modifiers={[
        fillMaxSize(),
        background(colors.surface),
        cornerRadius(16),
        paddingAll(16),
        openURL("wearwise://shortcut/today"),
      ]}
    >
      <Text color={colors.soft} style={{ fontSize: 13 }} maxLines={1}>
        {day ? day.title : "WearWise"}
      </Text>
      <Spacer modifiers={[height(6)]} />
      <Text
        color={colors.ink}
        style={{ fontSize: 17, fontWeight: "500" }}
        maxLines={4}
      >
        {day ? day.line : props.empty}
      </Text>
    </Column>
  );
}

const widget = createWidget<Props>("Today", Today, {
  days: [],
  empty: NOTHING_KNOWN,
  colors: COLORS,
});

/** Shows these days; with none, it asks for the app to be opened. */
export function showDays(days: WidgetDay[]): void {
  widget.updateSnapshot({ days, empty: NOTHING_KNOWN, colors: COLORS });
}
