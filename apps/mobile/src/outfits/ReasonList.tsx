import Check from "lucide-react-native/icons/check";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import { View } from "react-native";

import { AppText } from "../components";
import { useTheme } from "../theme";
import type { Reason } from "./suggestions";

/**
 * Why an outfit works, as the engine said it: positives first, then any cautions. A caution has
 * its own icon and is read out as "Worth knowing", so colour is never the only signal.
 */
export function ReasonList({ reasons }: { reasons: Reason[] }) {
  const { colors, space } = useTheme();
  if (reasons.length === 0) return null;
  return (
    <View style={{ gap: space[1] }}>
      {reasons.map((reason) => {
        const caution = reason.kind === "caution";
        const Icon = caution ? TriangleAlert : Check;
        return (
          <View
            key={reason.code}
            accessible
            accessibilityLabel={
              caution ? `Worth knowing: ${reason.text}` : reason.text
            }
            style={{ flexDirection: "row", gap: space[1] }}
          >
            <Icon
              size={16}
              color={caution ? colors.consider : colors["ink-soft"]}
              style={{ marginTop: 2 }}
            />
            <AppText variant="small" style={{ flex: 1 }}>
              {reason.text}
            </AppText>
          </View>
        );
      })}
    </View>
  );
}
