import { View } from "react-native";
import Svg, { Rect } from "react-native-svg";

import { AppText } from "../components";
import { useTheme } from "../theme";
import { type Insights, monthLabel } from "./insights";

type BarRow = {
  key: string;
  name: string;
  value: number;
  /** The number as shown, when it isn't the plain value ("57%"). */
  text?: string;
  swatch?: string | null;
};

/** Horizontal bars, one neutral colour; each row says its name and number in text. */
export function Bars({ label, rows }: { label: string; rows: BarRow[] }) {
  const { colors, space } = useTheme();
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <View style={{ gap: space[1] }}>
      <AppText variant="smallLabel" accessibilityRole="header">
        {label}
      </AppText>
      {rows.map((row) => (
        <View
          key={row.key}
          accessible
          accessibilityLabel={`${row.name}: ${row.text ?? row.value}`}
          style={{ gap: space[0] }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: space[1],
            }}
          >
            {row.swatch !== undefined && (
              <View
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: 3,
                  borderWidth: 1,
                  borderColor: colors["line-strong"],
                  backgroundColor: row.swatch ?? undefined,
                }}
              />
            )}
            <AppText variant="small" style={{ flex: 1 }}>
              {row.name}
            </AppText>
            <AppText variant="small" color="ink-soft">
              {row.text ?? row.value}
            </AppText>
          </View>
          <Svg width="100%" height={10}>
            <Rect width="100%" height={10} rx={3} fill={colors.tile} />
            <Rect
              width={`${(row.value / max) * 100}%`}
              height={10}
              rx={3}
              fill={colors["ink-soft"]}
            />
          </Svg>
        </View>
      ))}
    </View>
  );
}

const TALLEST = 104;

/** Days logged in each month, as columns; each is read out as "Oct 2026: 3 days". */
export function MonthBars({ months }: { months: Insights["by_month"] }) {
  const { colors, space } = useTheme();
  const max = Math.max(1, ...months.map((row) => row.days));
  return (
    <View
      style={{ flexDirection: "row", alignItems: "flex-end", gap: space[1] }}
    >
      {months.map((row) => (
        <View
          key={row.month}
          accessible
          accessibilityLabel={`${monthLabel(row.month)}: ${row.days} ${row.days === 1 ? "day" : "days"}`}
          style={{ flex: 1, alignItems: "center", gap: space[0] }}
        >
          {row.days > 0 && (
            <>
              <AppText variant="caption" color="ink-soft">
                {row.days}
              </AppText>
              <Svg width="70%" height={Math.max(4, (row.days / max) * TALLEST)}>
                <Rect
                  width="100%"
                  height="100%"
                  rx={3}
                  fill={colors["ink-soft"]}
                />
              </Svg>
            </>
          )}
          <View
            style={{ height: 1, width: "100%", backgroundColor: colors.line }}
          />
          <AppText variant="caption" color="ink-soft">
            {monthLabel(row.month).split(" ")[0]}
          </AppText>
        </View>
      ))}
    </View>
  );
}
