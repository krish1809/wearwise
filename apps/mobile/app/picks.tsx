import { useRouter } from "expo-router";
import ExternalLink from "lucide-react-native/icons/external-link";
import { View } from "react-native";

import { problemFrom } from "../src/api/errors";
import {
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorState,
  toast,
} from "../src/components";
import { BackScreen } from "../src/components/BackScreen";
import { formatRupees } from "../src/lib/money";
import { ReferenceData } from "../src/outfits/ReferenceData";
import {
  type Digest,
  type DigestPick,
  useLatestDigest,
  useNotForMe,
  useWorkOutPicks,
} from "../src/picks/picks";
import { Picture, PieceRow } from "../src/shopping/PieceRow";
import { openShop } from "../src/shopping/ShopSheet";
import { Screen, Waiting } from "../src/startup/StartGate";
import { useTheme } from "../src/theme";

/** What's in fashion, judged against what the person owns, as the website's /picks. */
export default function WeeklyPicks() {
  const router = useRouter();
  const digest = useLatestDigest();
  const workOut = useWorkOutPicks();
  const work = () =>
    workOut.mutate(undefined, {
      onError: (error) => toast.error(problemFrom(error).message),
    });

  if (digest.isError && !digest.data) {
    return (
      <Screen>
        <ErrorState
          title="Couldn't load your picks"
          message="Check your connection and try again."
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => void digest.refetch()}
            />
          }
        />
      </Screen>
    );
  }
  if (digest.data === undefined) return <Waiting />;
  const found = digest.data;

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
              Weekly picks
            </AppText>
            <AppText color="ink-soft">
              What&apos;s in fashion in India now, judged against what you
              already own. A trend becomes a pick only when it would add to your
              wardrobe, or when you already have it.
            </AppText>
          </View>
          {found === null ? (
            <EmptyState
              title="No picks yet"
              message="Working them out takes a few seconds: each trend is checked against every outfit you can make."
              action={
                <Button
                  label="Show this week's picks"
                  loading={workOut.isPending}
                  onPress={work}
                />
              }
            />
          ) : (
            <>
              <About digest={found} working={workOut.isPending} onWork={work} />
              {found.picks.map((pick) => (
                <PickCard
                  key={pick.id}
                  pick={pick}
                  familyHex={
                    new Map(reference.color_families.map((c) => [c.id, c.hex]))
                  }
                />
              ))}
            </>
          )}
        </BackScreen>
      )}
    </ReferenceData>
  );
}

function About({
  digest,
  working,
  onWork,
}: {
  digest: Digest;
  working: boolean;
  onWork: () => void;
}) {
  const { space } = useTheme();
  const router = useRouter();
  const sent = digest.status === "sent";
  const when = new Date(digest.worked_out_at).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <View style={{ gap: space[1], alignItems: "flex-start" }}>
      <AppText variant="title" accessibilityRole="header">
        {digest.subject}
      </AppText>
      <AppText variant="small" color="ink-soft">
        {`${sent ? "Emailed" : "Worked out"} ${when}.`}
      </AppText>
      {digest.note && <AppText color="ink-soft">{digest.note}</AppText>}
      {digest.note?.startsWith("Choose the occasions") && (
        <Button
          label="Choose your occasions"
          variant="secondary"
          onPress={() => router.navigate("/settings")}
        />
      )}
      {!sent && (
        <Button
          label="Work them out again"
          variant="secondary"
          loading={working}
          onPress={onWork}
        />
      )}
    </View>
  );
}

function PickCard({
  pick,
  familyHex,
}: {
  pick: DigestPick;
  familyHex: Map<string, string | null>;
}) {
  const { colors, space } = useTheme();
  const router = useRouter();
  const notForMe = useNotForMe();
  const owned = pick.kind === "owned";
  const label = owned
    ? "Already yours"
    : pick.verdict === "buy"
      ? "Worth buying"
      : "Worth a look";

  async function answer(value: boolean) {
    try {
      await notForMe.mutateAsync({ id: pick.id, notForMe: value });
      if (value)
        toast.success("Noted: picks like this come up less.", {
          action: { label: "Undo", onClick: () => void answer(false) },
        });
    } catch (error) {
      toast.error(problemFrom(error).message);
    }
  }

  return (
    <Card style={{ gap: space[2] }}>
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}
      >
        <Picture
          name={pick.name}
          piece={pick}
          familyHex={familyHex}
          size={48}
        />
        <View style={{ flex: 1 }}>
          <AppText variant="title" accessibilityRole="header">
            {pick.name}
          </AppText>
          <AppText variant="smallLabel" color="ink-soft">
            {label}
          </AppText>
        </View>
      </View>
      <AppText variant="small" color="ink-soft">
        In fashion now: {pick.trend_name}. {pick.trend_summary}
      </AppText>
      <AppText>{pick.text}</AppText>
      {pick.reasons.slice(0, 3).map((reason) => (
        <AppText key={reason.code} variant="small">
          {`• ${reason.text}`}
        </AppText>
      ))}
      {pick.items.length > 0 && (
        <>
          <AppText variant="smallLabel" accessibilityRole="header">
            {owned ? "Yours, and what to wear it with" : "Wear it with"}
          </AppText>
          {pick.items.map((item) => (
            <PieceRow
              key={item.id}
              name={item.display_name}
              piece={item}
              familyHex={familyHex}
              onPress={() =>
                router.push({ pathname: "/item/[id]", params: { id: item.id } })
              }
            />
          ))}
        </>
      )}
      {pick.links.length > 0 && (
        <>
          <AppText variant="smallLabel" accessibilityRole="header">
            {`Look for it${pick.usual_spend === null ? "" : ` (you usually spend up to ${formatRupees(pick.usual_spend)})`}`}
          </AppText>
          <View
            style={{ flexDirection: "row", flexWrap: "wrap", gap: space[1] }}
          >
            {pick.links.map((link) => (
              <Button
                key={link.shop_id}
                label={link.shop}
                accessibilityLabel={`${link.shop}, opens outside WearWise`}
                variant="secondary"
                icon={<ExternalLink size={16} color={colors["ink-soft"]} />}
                onPress={() => void openShop(link.url)}
              />
            ))}
          </View>
        </>
      )}
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}
      >
        {pick.not_for_me && (
          <AppText variant="small">Marked not for me.</AppText>
        )}
        <Button
          label={pick.not_for_me ? "Undo" : "Not for me"}
          accessibilityLabel={
            pick.not_for_me
              ? `Undo not for me: ${pick.name}`
              : `Not for me: ${pick.name}`
          }
          variant="quiet"
          disabled={notForMe.isPending}
          onPress={() => void answer(!pick.not_for_me)}
        />
      </View>
    </Card>
  );
}
