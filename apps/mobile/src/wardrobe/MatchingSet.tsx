import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { problemFrom } from "../api/errors";
import { AppText, Button, Card, toast } from "../components";
import { ItemPicker } from "../outfits/ItemPicker";
import { ItemThumb } from "../outfits/ItemThumb";
import { useTheme } from "../theme";
import { type Item, itemDetail, useSetLink } from "./wardrobe";

type Props = {
  item: Item;
  colourNames: Map<string, string>;
  categoryNames: Map<string, string>;
  familyHex: Map<string, string | null>;
};

/** The other pieces in the item's matching set, and adding or leaving one. */
export function MatchingSet({
  item,
  colourNames,
  categoryNames,
  familyHex,
}: Props) {
  const { colors, radius, space } = useTheme();
  const router = useRouter();
  const link = useSetLink(item.id);
  const [choosing, setChoosing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const members = item.set_members;

  async function add(otherId: string) {
    setProblem(null);
    try {
      await link.mutateAsync(otherId);
      setChoosing(false);
      toast.success("Added to the set");
    } catch (error) {
      setProblem(problemFrom(error).message);
    }
  }

  async function leave() {
    try {
      await link.mutateAsync(null);
      toast.success("Taken out of the set");
    } catch (error) {
      toast.error(problemFrom(error).message);
    }
  }

  return (
    <Card>
      <AppText variant="title" accessibilityRole="header">
        Matching set
      </AppText>
      <AppText color="ink-soft">
        Link pieces that belong together, like a suit&apos;s jacket and
        trousers.
      </AppText>
      {members.map((member) => {
        const detail = itemDetail(member, colourNames, categoryNames);
        return (
          <Pressable
            key={member.id}
            onPress={() =>
              router.push({ pathname: "/item/[id]", params: { id: member.id } })
            }
            accessibilityRole="link"
            accessibilityLabel={`${member.display_name}, ${detail}`}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: space[2],
              borderRadius: radius.control,
              backgroundColor: pressed ? colors.tile : "transparent",
            })}
          >
            <ItemThumb item={member} familyHex={familyHex} size={64} />
            <View style={{ flex: 1 }}>
              <AppText variant="label" numberOfLines={2}>
                {member.display_name}
              </AppText>
              <AppText variant="small" color="ink-soft">
                {detail}
              </AppText>
            </View>
          </Pressable>
        );
      })}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
        <Button
          label={members.length > 0 ? "Add another piece" : "Make a set"}
          variant="secondary"
          onPress={() => {
            setProblem(null);
            setChoosing(true);
          }}
        />
        {members.length > 0 && (
          <Button
            label="Take out of the set"
            variant="quiet"
            loading={link.isPending && !choosing}
            onPress={() => void leave()}
          />
        )}
      </View>
      {choosing && (
        <ItemPicker
          title="Pair with another item"
          intro={`Choose the piece that goes with ${item.display_name}.`}
          exclude={[item.id, ...members.map((member) => member.id)]}
          describe={(other) => itemDetail(other, colourNames, categoryNames)}
          problem={problem}
          busy={link.isPending}
          familyHex={familyHex}
          onClose={() => setChoosing(false)}
          onChoose={(other) => void add(other.id)}
        />
      )}
    </Card>
  );
}
