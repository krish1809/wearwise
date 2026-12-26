import { View } from "react-native";

import { AppText, Card } from "../components";
import { useTheme } from "../theme";
import { ReasonList } from "./ReasonList";
import type { Reason } from "./suggestions";

type Props = { score: number; good: boolean; reasons: Reason[] };

/** The engine's score for the outfit as it stands: a bar, the number, and the top reasons. */
export function ScoreMeter({ score, good, reasons }: Props) {
  const { colors, radius, space } = useTheme();
  const value = Math.round(score * 100);
  return (
    <Card style={{ gap: space[1] }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: space[2],
        }}
      >
        <AppText variant="label">
          {good ? "A good outfit" : "Could be better"}
        </AppText>
        <AppText variant="small" color="ink-soft">
          {`Score ${value} of 100`}
        </AppText>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Outfit score"
        accessibilityValue={{ min: 0, max: 100, now: value }}
        style={{
          height: 10,
          borderRadius: radius.chip,
          backgroundColor: colors.tile,
        }}
      >
        <View
          style={{
            width: `${value}%`,
            height: "100%",
            borderRadius: radius.chip,
            backgroundColor: colors["ink-soft"],
          }}
        />
      </View>
      <ReasonList reasons={reasons.slice(0, 3)} />
    </Card>
  );
}
