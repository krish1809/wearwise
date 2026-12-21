import Check from "lucide-react-native/icons/check";
import { Pressable, View } from "react-native";

import { AppText, Button } from "../components";
import { useTheme } from "../theme";
import { type ChosenItem, ItemThumb } from "./ItemThumb";

type Props = {
  item: ChosenItem;
  detail?: string;
  checked: boolean;
  disabled?: boolean;
  familyHex: Map<string, string | null>;
  onPress: () => void;
  /** Given, the row also has a button that opens the item. */
  onOpen?: () => void;
};

/** An item to tick off, in the laundry and on a packing list. */
export function CheckRow({
  item,
  detail,
  checked,
  disabled = false,
  familyHex,
  onPress,
  onOpen,
}: Props) {
  const { colors, radius, space } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        borderRadius: radius.card,
        backgroundColor: colors.surface,
      }}
    >
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="checkbox"
        accessibilityLabel={[item.display_name, detail]
          .filter(Boolean)
          .join(", ")}
        accessibilityState={{ checked, disabled }}
        style={({ pressed }) => ({
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          gap: space[2],
          padding: space[2],
          opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
        })}
      >
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 6,
            borderWidth: checked ? 0 : 1,
            borderColor: colors["line-strong"],
            backgroundColor: checked ? colors.denim : colors.surface,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {checked && <Check size={16} color={colors["on-ink"]} />}
        </View>
        <ItemThumb item={item} familyHex={familyHex} size={56} />
        <View style={{ flex: 1 }}>
          <AppText variant="label">{item.display_name}</AppText>
          {detail && (
            <AppText variant="small" color="ink-soft">
              {detail}
            </AppText>
          )}
        </View>
      </Pressable>
      {onOpen && (
        <Button
          label="Item"
          accessibilityLabel={`Open ${item.display_name}`}
          variant="quiet"
          onPress={onOpen}
        />
      )}
    </View>
  );
}
