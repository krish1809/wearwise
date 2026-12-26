import { useRouter } from "expo-router";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import Plus from "lucide-react-native/icons/plus";
import ShoppingBag from "lucide-react-native/icons/shopping-bag";
import { useState } from "react";
import { Pressable, View } from "react-native";

import {
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Skeleton,
} from "../../src/components";
import { BackScreen } from "../../src/components/BackScreen";
import { dayPhrase } from "../../src/lib/dates";
import { formatRupees } from "../../src/lib/money";
import { ReferenceData } from "../../src/outfits/ReferenceData";
import type { Reference } from "../../src/profile/profile";
import { Gaps } from "../../src/shopping/Gaps";
import { PieceRow } from "../../src/shopping/PieceRow";
import {
  type Candidate,
  priceMayHaveChanged,
  STATUSES,
  useCandidates,
} from "../../src/shopping/shopping";
import { VerdictBadge, verdictLabel } from "../../src/shopping/VerdictBadge";
import { StillWant } from "../../src/shopping/WaitPicker";
import { useTheme } from "../../src/theme";

/** Shopping, as on the website: what would add the most, then the person's list. */
export default function Shopping() {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <ReferenceData>
      {(reference) => (
        <BackScreen
          back="More"
          onBack={() =>
            router.canGoBack() ? router.back() : router.replace("/settings")
          }
        >
          <View>
            <AppText variant="heading" accessibilityRole="header">
              Shopping
            </AppText>
            <AppText color="ink-soft">
              See what something would add to your wardrobe before you buy it.
            </AppText>
          </View>
          <Button
            label="Add something"
            icon={<Plus size={20} color={colors["on-ink"]} />}
            onPress={() => router.push("/shopping/new")}
          />
          <Gaps />
          <List reference={reference} />
          <Plans />
        </BackScreen>
      )}
    </ReferenceData>
  );
}

function List({ reference }: { reference: Reference }) {
  const { colors, space } = useTheme();
  const router = useRouter();
  const candidates = useCandidates();
  const familyHex = new Map(reference.color_families.map((c) => [c.id, c.hex]));
  const rows = candidates.data?.candidates ?? [];
  const due = rows.filter((row) => row.reminder_due);

  return (
    <View style={{ gap: space[2] }}>
      <AppText variant="title" accessibilityRole="header">
        Your shopping list
      </AppText>
      {candidates.isError && !candidates.data ? (
        <ErrorState
          title="Couldn't load your shopping list"
          message="Check your connection and try again."
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => void candidates.refetch()}
            />
          }
        />
      ) : !candidates.data ? (
        <View accessible accessibilityLabel="Loading your shopping list">
          <Skeleton height={96} rounded="card" />
        </View>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag size={32} color={colors["ink-soft"]} />}
          title="Nothing on your list yet"
          message="Add something you're thinking of buying, or a staple from the list above, to see what it would add."
        />
      ) : (
        <>
          {rows.filter((row) => row.status !== "purchased").length >= 2 && (
            <Button
              label="Compare side by side"
              variant="secondary"
              onPress={() => router.push("/shopping/compare")}
            />
          )}
          {due.length > 0 && (
            <Card highlight style={{ gap: space[3] }}>
              <AppText variant="label" color="clay" accessibilityRole="header">
                Still want it?
              </AppText>
              {due.map((row) => (
                <View key={row.id} style={{ gap: space[1] }}>
                  <AppText variant="label">{row.display_name}</AppText>
                  <StillWant candidate={row} />
                </View>
              ))}
            </Card>
          )}
          {STATUSES.map((status) => {
            const inStatus = rows.filter((row) => row.status === status.id);
            if (inStatus.length === 0) return null;
            return (
              <StatusGroup
                key={status.id}
                name={status.name}
                candidates={inStatus}
                familyHex={familyHex}
                tucked={status.id === "skipped" || status.id === "purchased"}
              />
            );
          })}
        </>
      )}
    </View>
  );
}

function Plans() {
  const { space } = useTheme();
  const router = useRouter();
  return (
    <View style={{ gap: space[2] }}>
      <AppText variant="title" accessibilityRole="header">
        Plan your buying
      </AppText>
      <AppText variant="small" color="ink-soft">
        A staged plan, best first, for a small wardrobe or starting from
        nothing.
      </AppText>
      <Button
        label="Plan a starter wardrobe"
        variant="secondary"
        onPress={() => router.push("/shopping/plan")}
      />
      <AppText variant="small" color="ink-soft">
        Which things on your list to buy for the most new outfits, without going
        over.
      </AppText>
      <Button
        label="Split a budget"
        variant="secondary"
        onPress={() => router.push("/shopping/budget")}
      />
    </View>
  );
}

/** Everything that stands in one place; what's over (skipped, bought) starts folded. */
function StatusGroup({
  name,
  candidates,
  familyHex,
  tucked,
}: {
  name: string;
  candidates: Candidate[];
  familyHex: Map<string, string | null>;
  tucked: boolean;
}) {
  const { colors, minTarget, space } = useTheme();
  const [open, setOpen] = useState(!tucked);
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <View style={{ gap: space[1] }}>
      {tucked ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(!open)}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: space[0],
            minHeight: minTarget,
          }}
        >
          <AppText variant="smallLabel" color="ink-soft">
            {`${name} (${candidates.length})`}
          </AppText>
          <Chevron size={16} color={colors["ink-soft"]} />
        </Pressable>
      ) : (
        <AppText
          variant="smallLabel"
          color="ink-soft"
          accessibilityRole="header"
        >
          {name}
        </AppText>
      )}
      {open &&
        candidates.map((candidate) => (
          <CandidateRow
            key={candidate.id}
            candidate={candidate}
            familyHex={familyHex}
          />
        ))}
    </View>
  );
}

function CandidateRow({
  candidate,
  familyHex,
}: {
  candidate: Candidate;
  familyHex: Map<string, string | null>;
}) {
  const router = useRouter();
  const bought = candidate.status === "purchased";
  const checked = candidate.price_checked_at;
  const price =
    candidate.price !== null && checked
      ? `${formatRupees(candidate.price)} · ${candidate.source === "link" ? "checked" : "noted"} ${dayPhrase(checked.slice(0, 10))}`
      : null;
  const stale = price !== null && priceMayHaveChanged(checked);
  const waiting =
    candidate.remind_on && !candidate.reminder_due
      ? `Asking again ${dayPhrase(candidate.remind_on)}`
      : null;
  return (
    <PieceRow
      name={candidate.display_name}
      piece={candidate}
      familyHex={familyHex}
      label={[
        candidate.display_name,
        bought ? null : verdictLabel(candidate.verdict),
        price,
        stale ? "may have changed" : null,
        waiting,
      ]
        .filter(Boolean)
        .join(", ")}
      onPress={() =>
        router.push({
          pathname: "/shopping/[id]",
          params: { id: candidate.id },
        })
      }
    >
      {!bought && <VerdictBadge verdict={candidate.verdict} />}
      {price && (
        <AppText variant="small" color="ink-soft">
          {price}
        </AppText>
      )}
      {stale && (
        <AppText variant="small" color="consider">
          May have changed
        </AppText>
      )}
      {waiting && (
        <AppText variant="small" color="ink-soft">
          {waiting}
        </AppText>
      )}
    </PieceRow>
  );
}
