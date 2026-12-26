import CircleCheck from "lucide-react-native/icons/circle-check";
import CircleQuestionMark from "lucide-react-native/icons/circle-question-mark";
import CircleX from "lucide-react-native/icons/circle-x";
import { View } from "react-native";

import { AppText } from "../components";
import { useTheme } from "../theme";

const VERDICTS = {
  buy: { label: "Buy", icon: CircleCheck },
  consider: { label: "Consider", icon: CircleQuestionMark },
  skip: { label: "Skip", icon: CircleX },
} as const;
type Verdict = keyof typeof VERDICTS;

const NOT_CHECKED = "Not checked yet";

export function verdictLabel(verdict: string | null): string {
  return VERDICTS[verdict as Verdict]?.label ?? NOT_CHECKED;
}

/** Buy, Consider, or Skip: always the word with its icon, never colour alone. */
export function VerdictBadge({
  verdict,
  large = false,
}: {
  verdict: string | null;
  large?: boolean;
}) {
  const { colors, space } = useTheme();
  const found = VERDICTS[verdict as Verdict];
  if (!found) {
    return (
      <AppText variant="small" color="ink-soft">
        {NOT_CHECKED}
      </AppText>
    );
  }
  const color = verdict as Verdict;
  const Icon = found.icon;
  return (
    <View
      accessible
      accessibilityLabel={found.label}
      style={{ flexDirection: "row", alignItems: "center", gap: space[0] }}
    >
      <Icon size={large ? 24 : 16} color={colors[color]} />
      <AppText variant={large ? "title" : "smallLabel"} color={color}>
        {found.label}
      </AppText>
    </View>
  );
}
