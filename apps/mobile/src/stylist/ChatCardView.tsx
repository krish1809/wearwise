import { type Href, useRouter } from "expo-router";
import Check from "lucide-react-native/icons/check";
import X from "lucide-react-native/icons/x";
import { useState } from "react";
import { View } from "react-native";

import { problemFrom } from "../api/errors";
import { AppText, Button, Card, OutfitBoard, toast } from "../components";
import { boardReference, useBoardPieces } from "../outfits/board";
import { ItemThumb } from "../outfits/ItemThumb";
import type { Reference } from "../profile/profile";
import { Picture, PieceRow } from "../shopping/PieceRow";
import { ShopSheet } from "../shopping/ShopSheet";
import { VerdictBadge, verdictLabel } from "../shopping/VerdictBadge";
import { useTheme } from "../theme";
import { type ChatAction, type ChatCard, useDecide } from "./stylist";

/** One card in a reply: the app's own components, showing real rows by id. */
export function ChatCardView({
  card,
  reference,
  threadId,
}: {
  card: ChatCard;
  reference: Reference;
  threadId: string | null;
}) {
  const router = useRouter();
  const familyHex = new Map(reference.color_families.map((c) => [c.id, c.hex]));
  if (card.removed && card.type !== "outfit") {
    return (
      <AppText variant="small" color="ink-soft">
        No longer in your wardrobe or list.
      </AppText>
    );
  }
  if (card.type === "outfit") {
    return <OutfitCard card={card} reference={reference} />;
  }
  if (card.type === "item" && card.items[0]) {
    const item = card.items[0];
    return (
      <PieceRow
        name={item.display_name}
        piece={item}
        familyHex={familyHex}
        onPress={() =>
          router.push({ pathname: "/item/[id]", params: { id: item.id } })
        }
      />
    );
  }
  if (card.type === "candidate" && card.candidate) {
    const { id, display_name, verdict } = card.candidate;
    return (
      <PieceRow
        name={display_name}
        piece={card.candidate}
        familyHex={familyHex}
        label={`${display_name}, ${verdictLabel(verdict)}`}
        onPress={() =>
          router.push({ pathname: "/shopping/[id]", params: { id } })
        }
      >
        <VerdictBadge verdict={verdict} />
      </PieceRow>
    );
  }
  if (card.type === "staple" && card.staple) {
    return <StapleCard staple={card.staple} />;
  }
  if (card.type === "action" && card.action) {
    return (
      <ActionCard
        action={card.action}
        threadId={threadId}
        familyHex={familyHex}
      />
    );
  }
  return null;
}

function OutfitCard({
  card,
  reference,
}: {
  card: ChatCard;
  reference: Reference;
}) {
  const { space } = useTheme();
  const pieces = useBoardPieces(
    card.items.map((item) => ({ slot: item.slot, item })),
  );
  return (
    <View style={{ gap: space[0], maxWidth: 320 }}>
      <OutfitBoard
        size="small"
        pieces={pieces}
        {...boardReference(reference)}
      />
      <AppText variant="small" color="ink-soft">
        {`${card.items.map((item) => item.display_name).join(", ")}${card.removed ? " (a piece has since been removed)" : ""}`}
      </AppText>
    </View>
  );
}

function StapleCard({ staple }: { staple: NonNullable<ChatCard["staple"]> }) {
  const { space } = useTheme();
  const [finding, setFinding] = useState(false);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
      <Picture
        name={staple.name}
        piece={{ slot: staple.slot, color_primary: "", color_hex: staple.hex }}
        familyHex={new Map()}
        size={48}
      />
      <AppText style={{ flex: 1 }}>{staple.name}</AppText>
      <Button
        label="Find it"
        accessibilityLabel={`Find it in shops: ${staple.name}`}
        variant="secondary"
        onPress={() => setFinding(true)}
      />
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

/** Where to see what a confirmed proposal did. */
const DONE_LINKS: Record<
  string,
  (result: Record<string, string>) => { href: Href; label: string }
> = {
  save_outfit: (r) => ({
    href: { pathname: "/outfit/[id]", params: { id: r.outfit_id } },
    label: "See the outfit",
  }),
  plan_outfit: () => ({ href: "/week", label: "See My Week" }),
  add_to_list: (r) => ({
    href: { pathname: "/shopping/[id]", params: { id: r.candidate_id } },
    label: "See it on your list",
  }),
  log_wear: () => ({ href: "/worn", label: "See the wear log" }),
};

/** Something the stylist proposes to change; nothing happens until it's confirmed. */
function ActionCard({
  action,
  threadId,
  familyHex,
}: {
  action: ChatAction;
  threadId: string | null;
  familyHex: Map<string, string | null>;
}) {
  const { colors, space } = useTheme();
  const router = useRouter();
  const decide = useDecide(threadId);
  const choose = (confirm: boolean) =>
    decide.mutate(
      { id: action.id, confirm },
      {
        onSuccess: () => confirm && toast.success("Done"),
        onError: (error) => toast.error(problemFrom(error).message),
      },
    );
  const done = action.status === "done";
  const link = done ? DONE_LINKS[action.kind]?.(action.result) : undefined;
  return (
    <Card style={{ gap: space[2] }}>
      <AppText variant="smallLabel">{action.summary}</AppText>
      {action.items.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[1] }}>
          {action.items.map((item) => (
            <ItemThumb
              key={item.id}
              item={item}
              familyHex={familyHex}
              size={48}
            />
          ))}
        </View>
      )}
      {action.status === "pending" ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[1] }}>
          <Button
            label="Confirm"
            accessibilityLabel={`Confirm: ${action.summary}`}
            loading={decide.isPending}
            onPress={() => choose(true)}
          />
          <Button
            label="Not now"
            accessibilityLabel={`Not now: ${action.summary}`}
            variant="secondary"
            disabled={decide.isPending}
            onPress={() => choose(false)}
          />
        </View>
      ) : (
        <View
          style={{ flexDirection: "row", alignItems: "center", gap: space[0] }}
        >
          {done ? (
            <Check size={16} color={colors.buy} />
          ) : (
            <X size={16} color={colors["ink-soft"]} />
          )}
          <AppText variant="small" color={done ? "ink" : "ink-soft"}>
            {done ? "Done." : "Not done."}
          </AppText>
        </View>
      )}
      {link && (
        <Button
          label={link.label}
          variant="secondary"
          onPress={() => router.navigate(link.href)}
        />
      )}
    </Card>
  );
}
