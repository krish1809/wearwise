import { useRouter } from "expo-router";
import { type ComponentProps, useState } from "react";
import { Pressable, View } from "react-native";

import { problemFrom } from "../api/errors";
import { AppText, Button, Card, toast } from "../components";
import { ItemPicker } from "../outfits/ItemPicker";
import { ItemThumb } from "../outfits/ItemThumb";
import { useStillOpen } from "../lib/useStillOpen";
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
  const members = item.set_members;

  async function add(otherId: string): Promise<string | null> {
    try {
      await link.mutateAsync(otherId);
      toast.success("Added to the set");
      return null;
    } catch (error) {
      return problemFrom(error).message;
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
          onPress={() => setChoosing(true)}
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
        <PairSheet
          intro={`Choose the piece that goes with ${item.display_name}.`}
          exclude={[item.id, ...members.map((member) => member.id)]}
          describe={(other) => itemDetail(other, colourNames, categoryNames)}
          busy={link.isPending}
          familyHex={familyHex}
          onClose={() => setChoosing(false)}
          onAdd={add}
        />
      )}
    </Card>
  );
}

/** Choosing the piece to pair with. Mounted only while it's open. */
function PairSheet({
  onAdd,
  ...picker
}: Omit<ComponentProps<typeof ItemPicker>, "title" | "problem" | "onChoose"> & {
  /** Adds the piece; answers what went wrong, or null. */
  onAdd: (otherId: string) => Promise<string | null>;
}) {
  const stillOpen = useStillOpen();
  const [problem, setProblem] = useState<string | null>(null);

  async function choose(otherId: string) {
    setProblem(null);
    const wrong = await onAdd(otherId);
    if (!stillOpen()) {
      if (wrong) toast.error(wrong);
    } else if (wrong) setProblem(wrong);
    else picker.onClose();
  }

  return (
    <ItemPicker
      {...picker}
      title="Pair with another item"
      problem={problem}
      onChoose={(other) => void choose(other.id)}
    />
  );
}
