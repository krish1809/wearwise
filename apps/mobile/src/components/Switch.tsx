import { Switch as NativeSwitch, type SwitchProps } from "react-native";

import { useTheme } from "../theme";

/** The system's switch in our colours. Android draws the thumb of a switch that's on in its own
 * green unless it's given one. */
export function Switch(
  props: Omit<SwitchProps, "thumbColor" | "trackColor"> & { value: boolean },
) {
  const { colors } = useTheme();
  return (
    <NativeSwitch
      {...props}
      trackColor={{ true: colors.denim, false: colors.line }}
      thumbColor={props.value ? colors["on-ink"] : colors.white}
    />
  );
}
