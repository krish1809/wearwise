import Check from "lucide-react-native/icons/check";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { problemFrom } from "../api/errors";
import { AppText, Button, toast } from "../components";
import { formatRupees } from "../lib/money";
import { lowerFirst } from "../lib/text";
import { useTheme } from "../theme";
import { Picture } from "./PieceRow";
import { ShopSheet } from "./ShopSheet";
import { type Staple, useAddStaple } from "./shopping";

/**
 * A staple with "Add to list", or a note when it's already there; its name finds it in shops.
 * With `cost`, the person's usual spend for its kind shows under the name. With `live`, the page
 * asks for its staples again after every change to the list, so they say what's on it now.
 */
export function StapleRow({
  staple,
  cost = false,
  live = false,
}: {
  staple: Staple;
  cost?: boolean;
  live?: boolean;
}) {
  const { colors, minTarget, space } = useTheme();
  const add = useAddStaple();
  const [finding, setFinding] = useState(false);
  // Anywhere else, such as a plan worked out once, doesn't hear about what was added since.
  const [added, setAdded] = useState(false);

  const spend =
    staple.usual_spend === null
      ? "No usual spend"
      : `About ${formatRupees(staple.usual_spend)}, your usual spend`;

  async function addStaple() {
    try {
      await add.mutateAsync(staple.id);
      setAdded(true);
      toast.success(`${staple.name} added to your list`);
    } catch (error) {
      toast.error(problemFrom(error).message);
    }
  }

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
      <Picture
        name={staple.name}
        piece={{
          category_id: staple.category_id,
          slot: staple.slot,
          color_primary: staple.color,
          color_hex: staple.hex,
        }}
        familyHex={new Map()}
        size={48}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${staple.name}${cost ? `, ${lowerFirst(spend)}` : ""}: find it in shops`}
        onPress={() => setFinding(true)}
        style={{ flex: 1, minHeight: minTarget, justifyContent: "center" }}
      >
        <AppText style={{ textDecorationLine: "underline" }}>
          {staple.name}
        </AppText>
        {cost && (
          <AppText variant="small" color="ink-soft">
            {spend}
          </AppText>
        )}
      </Pressable>
      {staple.on_list || (added && !live) ? (
        <View
          accessible
          accessibilityLabel={`${staple.name}: on your list`}
          style={{ flexDirection: "row", alignItems: "center", gap: space[0] }}
        >
          <Check size={16} color={colors["ink-soft"]} />
          <AppText variant="small" color="ink-soft">
            On your list
          </AppText>
        </View>
      ) : (
        <Button
          label="Add to list"
          accessibilityLabel={`Add to list: ${staple.name}`}
          variant="secondary"
          loading={add.isPending}
          onPress={() => void addStaple()}
        />
      )}
      {finding && (
        <ShopSheet
          target={{ archetypeId: staple.id }}
          name={staple.name}
          onClose={() => setFinding(false)}
        />
      )}
    </View>
  );
}
