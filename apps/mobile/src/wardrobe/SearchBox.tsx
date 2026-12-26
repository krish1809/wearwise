import Search from "lucide-react-native/icons/search";
import { TextInput, View } from "react-native";

import { useTheme } from "../theme";

type Props = {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
};

/** The box that searches the wardrobe. */
export function SearchBox({ value, onChangeText, placeholder }: Props) {
  const { colors, fonts, minTarget, radius, space } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: space[1],
        minHeight: minTarget,
        paddingHorizontal: space[2],
        borderRadius: radius.control,
        borderWidth: 1,
        borderColor: colors["line-strong"],
        backgroundColor: colors.surface,
      }}
    >
      <Search size={20} color={colors["ink-soft"]} />
      <TextInput
        testID="wardrobe-search"
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors["ink-soft"]}
        accessibilityLabel="Search your wardrobe"
        returnKeyType="search"
        autoCorrect={false}
        style={{
          flex: 1,
          minHeight: minTarget,
          color: colors.ink,
          fontFamily: fonts.text,
          fontSize: 16,
        }}
      />
    </View>
  );
}
