import type { ComponentRef, Ref } from "react";
import { StyleSheet, TextInput, type TextInputProps, View } from "react-native";

import { useTheme } from "../theme";
import { AppText } from "./AppText";

/** What a ref to a TextField holds: the text box, for `focus()`. */
export type TextFieldHandle = ComponentRef<typeof TextInput>;

type Props = Omit<TextInputProps, "style" | "placeholderTextColor"> & {
  /** Always shown above the box; screen readers read it as the field's name. */
  label: string;
  /** A line under the box, such as "At least 8 characters". */
  hint?: string;
  /** Says what's wrong and what to do; replaces the hint and turns the edge red. */
  error?: string;
  /** For moving to the next field from the keyboard's Next key. */
  ref?: Ref<TextFieldHandle>;
};

export function TextField({
  label,
  hint,
  error,
  editable = true,
  ref,
  ...props
}: Props) {
  const { colors, radius, minTarget, space, fonts } = useTheme();
  const note = error ?? hint;
  return (
    <View style={{ gap: space[0] }}>
      <AppText variant="smallLabel">{label}</AppText>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        accessibilityHint={note}
        accessibilityState={{ disabled: !editable }}
        editable={editable}
        placeholderTextColor={colors["ink-soft"]}
        style={[
          styles.input,
          {
            minHeight: minTarget,
            borderRadius: radius.control,
            paddingHorizontal: space[2],
            borderColor: error ? colors.skip : colors["line-strong"],
            borderWidth: error ? 2 : 1,
            backgroundColor: editable ? colors.surface : colors.tile,
            color: colors.ink,
            fontFamily: fonts.text,
          },
        ]}
        {...props}
      />
      {note && (
        <AppText variant="small" color={error ? "skip" : "ink-soft"}>
          {note}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  input: { fontSize: 16 },
});
