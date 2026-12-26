import { Spacer, Text, VStack } from "@expo/ui/swift-ui";
import {
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  widgetURL,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

import { COLORS, NOTHING_KNOWN, type WidgetDay } from "./days";

type Props = { title: string; line: string; colors: typeof COLORS };

// Drawn outside the app, where only its props and Expo's own parts exist.
function Today(props: Props, environment: WidgetEnvironment) {
  "widget";
  const colors =
    environment.colorScheme === "dark" ? props.colors.dark : props.colors.light;
  return (
    <VStack
      alignment="leading"
      spacing={6}
      modifiers={[
        frame({
          maxWidth: Infinity,
          maxHeight: Infinity,
          alignment: "topLeading",
        }),
        containerBackground(colors.surface, "widget"),
        widgetURL("wearwise://shortcut/today"),
      ]}
    >
      <Text
        modifiers={[
          font({ size: 13 }),
          foregroundStyle(colors.soft),
          lineLimit(2),
        ]}
      >
        {props.title}
      </Text>
      <Text
        modifiers={[
          font({ size: 17, weight: "medium" }),
          foregroundStyle(colors.ink),
          lineLimit(4),
        ]}
      >
        {props.line}
      </Text>
      <Spacer />
    </VStack>
  );
}

const nothing: Props = {
  title: "WearWise",
  line: NOTHING_KNOWN,
  colors: COLORS,
};

const widget = createWidget<Props>("Today", Today, nothing);

/** Shows each day from its midnight; after the last, it asks for the app to be opened. */
export function showDays(days: WidgetDay[]): void {
  const last = days.at(-1);
  if (!last) return widget.updateSnapshot(nothing);
  const after = new Date(`${last.day}T00:00:00`);
  after.setDate(after.getDate() + 1);
  widget.updateTimeline([
    ...days.map(({ day, title, line }) => ({
      date: new Date(`${day}T00:00:00`),
      props: { title, line, colors: COLORS },
    })),
    { date: after, props: nothing },
  ]);
}
