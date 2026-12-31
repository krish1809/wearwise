import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import ExternalLink from "lucide-react-native/icons/external-link";
import Pencil from "lucide-react-native/icons/pencil";
import ShoppingBag from "lucide-react-native/icons/shopping-bag";
import { useState } from "react";
import { Alert as Confirm, View } from "react-native";

import { usePhotoSource } from "../../src/api/photos";
import { ApiRequestError, problemFrom } from "../../src/api/errors";
import {
  Alert,
  AppText,
  Button,
  EmptyState,
  ErrorState,
  FilterChip,
  ItemPhoto,
  type PhotoSource,
  Skeleton,
  toast,
} from "../../src/components";
import { BackScreen } from "../../src/components/BackScreen";
import { dayPhrase } from "../../src/lib/dates";
import { formatRupees } from "../../src/lib/money";
import { type Reference, useReference } from "../../src/profile/profile";
import { AnalysisPanel } from "../../src/shopping/AnalysisPanel";
import { NeedsOccasions } from "../../src/shopping/NeedsOccasions";
import { PurchaseSheet } from "../../src/shopping/PurchaseSheet";
import { openShop, ShopSheet } from "../../src/shopping/ShopSheet";
import {
  type Candidate,
  needsOccasions,
  priceMayHaveChanged,
  siteOf,
  STATUSES,
  useAnalysis,
  useCandidate,
  useDeleteCandidate,
  useUpdateCandidate,
} from "../../src/shopping/shopping";
import { WAITING, WaitPicker } from "../../src/shopping/WaitPicker";
import { Screen, Waiting } from "../../src/startup/StartGate";
import { useTheme } from "../../src/theme";

/** "Should I buy this?": one thing on the list, and what it would add, as on the website. */
export default function CandidatePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const candidate = useCandidate(id);
  const reference = useReference();
  const back = () =>
    router.canGoBack() ? router.back() : router.replace("/shopping");

  if (
    candidate.error instanceof ApiRequestError &&
    candidate.error.problem.code === "candidate_not_found"
  ) {
    return (
      <Screen>
        <EmptyState
          title="That isn't on your shopping list"
          message="It may have been deleted."
          action={<Button label="Go back" variant="secondary" onPress={back} />}
        />
      </Screen>
    );
  }
  if (
    (candidate.isError && !candidate.data) ||
    (reference.isError && !reference.data)
  ) {
    return (
      <Screen>
        <ErrorState
          title="Couldn't load this"
          message="Check your connection and try again."
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => {
                void candidate.refetch();
                void reference.refetch();
              }}
            />
          }
        />
      </Screen>
    );
  }
  if (!candidate.data || !reference.data) return <Waiting />;
  return (
    <BackScreen back="Shopping" onBack={back}>
      <Details
        candidate={candidate.data}
        reference={reference.data}
        onBack={back}
      />
    </BackScreen>
  );
}

function Details({
  candidate,
  reference,
  onBack,
}: {
  candidate: Candidate;
  reference: Reference;
  onBack: () => void;
}) {
  const { colors, radius, space } = useTheme();
  const router = useRouter();
  const navigation = useNavigation();
  const remove = useDeleteCandidate(candidate.id);
  const [buying, setBuying] = useState(false);
  const bought = candidate.status === "purchased";
  const { item_id: itemId } = candidate;

  function confirmDelete() {
    Confirm.alert(
      `Remove ${candidate.display_name}?`,
      "It comes off your shopping list, with its photo. To keep it but set it aside, mark it Skipped instead.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () =>
            void remove.mutateAsync().then(
              () => {
                toast.success(
                  `${candidate.display_name} removed from your list`,
                );
                // They may have gone elsewhere while it was removed.
                if (navigation.isFocused()) onBack();
              },
              (error: unknown) => toast.error(problemFrom(error).message),
            ),
        },
      ],
    );
  }

  return (
    <>
      <View
        style={{
          height: 280,
          alignItems: "center",
          justifyContent: "center",
          padding: space[3],
          borderRadius: radius.card,
          backgroundColor: colors.tile,
        }}
      >
        <Photo candidate={candidate} reference={reference} />
      </View>
      <View>
        <AppText variant="heading" accessibilityRole="header">
          {candidate.display_name}
        </AppText>
        {candidate.brand && (
          <AppText color="ink-soft">{candidate.brand}</AppText>
        )}
      </View>
      <Facts candidate={candidate} />
      {bought ? (
        <>
          <Alert>You bought this.</Alert>
          {itemId && (
            <Button
              label="See it in your wardrobe"
              variant="secondary"
              onPress={() =>
                router.push({ pathname: "/item/[id]", params: { id: itemId } })
              }
            />
          )}
        </>
      ) : (
        <>
          <StatusPicker candidate={candidate} />
          {WAITING.includes(candidate.status) && (
            <WaitPicker candidate={candidate} />
          )}
          <View
            style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}
          >
            <Button label="I bought it" onPress={() => setBuying(true)} />
            <Button
              label="Edit"
              variant="secondary"
              icon={<Pencil size={20} color={colors.ink} />}
              onPress={() =>
                router.push({
                  pathname: "/shopping/edit/[id]",
                  params: { id: candidate.id },
                })
              }
            />
            <Button
              label="Delete"
              variant="quiet"
              loading={remove.isPending}
              onPress={confirmDelete}
            />
          </View>
          <Adds candidate={candidate} reference={reference} />
        </>
      )}
      {buying && (
        <PurchaseSheet
          candidate={candidate}
          onClose={() => setBuying(false)}
          onBought={(id) => {
            if (navigation.isFocused())
              router.replace({ pathname: "/item/[id]", params: { id } });
          }}
        />
      )}
    </>
  );
}

function Photo({
  candidate,
  reference,
}: {
  candidate: Candidate;
  reference: Reference;
}) {
  const own = usePhotoSource(candidate.photo?.id ?? "", "full");
  const family = reference.color_families.find(
    (c) => c.id === candidate.color_primary,
  );
  return (
    <ItemPhoto
      photo={
        candidate.photo
          ? (own as PhotoSource)
          : candidate.image_url
            ? { uri: candidate.image_url }
            : null
      }
      alt={candidate.display_name}
      kind={candidate}
      hex={candidate.color_hex ?? family?.hex}
    />
  );
}

const SOURCES: Record<string, string> = {
  manual: "Added by you",
  archetype: "A wardrobe staple, not a product",
  catalog: "From the demo catalogue: an example, not for sale",
};

/** Where it came from, its price and when that was noted, and the way to the shop. */
function Facts({ candidate }: { candidate: Candidate }) {
  const { colors, space } = useTheme();
  const [finding, setFinding] = useState(false);
  const { url, price, price_checked_at: checked } = candidate;
  const site = siteOf(url);
  const read = candidate.source === "link";
  const rows: [string, string][] = [
    [
      "From",
      read && site
        ? `${site}, read from the page you pasted`
        : (site ?? SOURCES[candidate.source] ?? "Added by you"),
    ],
  ];
  if (price !== null)
    rows.push([
      "Price",
      `${formatRupees(price)}${checked ? ` · ${read ? "checked" : "noted"} ${dayPhrase(checked.slice(0, 10))}` : ""}`,
    ]);
  if (candidate.target_price !== null)
    rows.push(["You'd pay", formatRupees(candidate.target_price)]);
  if (candidate.size_label) rows.push(["Size", candidate.size_label]);

  return (
    <View style={{ gap: space[1], alignItems: "flex-start" }}>
      {rows.map(([term, value]) => (
        <AppText key={term} variant="small">
          <AppText variant="small" color="ink-soft">
            {term}:{" "}
          </AppText>
          {value}
        </AppText>
      ))}
      {price !== null && priceMayHaveChanged(checked) && (
        <AppText variant="small" color="consider">
          The price may have changed since.
        </AppText>
      )}
      {candidate.notes && <AppText variant="small">{candidate.notes}</AppText>}
      {url ? (
        <Button
          label="See it in the shop"
          accessibilityLabel="See it in the shop, opens outside WearWise"
          variant="secondary"
          icon={<ExternalLink size={20} color={colors.ink} />}
          onPress={() => void openShop(url)}
        />
      ) : (
        candidate.status !== "purchased" && (
          <Button
            label="Find it in shops"
            variant="secondary"
            icon={<ShoppingBag size={20} color={colors.ink} />}
            onPress={() => setFinding(true)}
          />
        )
      )}
      {finding && (
        <ShopSheet
          target={{ candidateId: candidate.id }}
          name={candidate.display_name}
          onClose={() => setFinding(false)}
        />
      )}
    </View>
  );
}

function StatusPicker({ candidate }: { candidate: Candidate }) {
  const { space } = useTheme();
  const update = useUpdateCandidate(candidate.id);

  async function choose(status: string, undoable = true) {
    const before = candidate.status;
    if (undoable && status === before) return;
    try {
      await update.mutateAsync({ status });
      if (status === "skipped" && undoable) {
        toast.success("Skipped", {
          action: { label: "Undo", onClick: () => void choose(before, false) },
        });
      }
    } catch (error) {
      toast.error(problemFrom(error).message);
    }
  }

  return (
    <View
      accessibilityLabel="Where it stands"
      style={{ flexDirection: "row", flexWrap: "wrap", gap: space[1] }}
    >
      {STATUSES.filter((status) => status.id !== "purchased").map((status) => (
        <FilterChip
          key={status.id}
          label={status.name}
          selected={candidate.status === status.id}
          disabled={update.isPending}
          onPress={() => void choose(status.id)}
        />
      ))}
    </View>
  );
}

/** What it would add to the wardrobe. */
function Adds({
  candidate,
  reference,
}: {
  candidate: Candidate;
  reference: Reference;
}) {
  const analysis = useAnalysis(candidate.id);
  if (needsOccasions(analysis.error)) return <NeedsOccasions />;
  if (analysis.data) {
    return (
      <AnalysisPanel
        analysis={analysis.data}
        candidate={candidate}
        reference={reference}
      />
    );
  }
  if (analysis.isError) {
    return (
      <ErrorState
        title="Couldn't work out what it would add"
        message={problemFrom(analysis.error).message}
        action={
          <Button
            label="Try again"
            variant="secondary"
            onPress={() => void analysis.refetch()}
          />
        }
      />
    );
  }
  return (
    <View accessible accessibilityLabel="Working out what it would add">
      <Skeleton height={160} rounded="card" />
    </View>
  );
}
