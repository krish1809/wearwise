import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";

import {
  Alert,
  AppText,
  Button,
  Card,
  EmptyState,
  ErrorState,
} from "../../src/components";
import { BackScreen } from "../../src/components/BackScreen";
import { useInsights } from "../../src/home/today";
import { Bars, MonthBars } from "../../src/insights/Bars";
import { ChallengeCard } from "../../src/insights/ChallengeCard";
import { CoverageMap } from "../../src/insights/CoverageMap";
import { type Insights, percent } from "../../src/insights/insights";
import { dayPhrase } from "../../src/lib/dates";
import { formatRupees } from "../../src/lib/money";
import { ReferenceData } from "../../src/outfits/ReferenceData";
import type { Reference } from "../../src/profile/profile";
import { PieceRow } from "../../src/shopping/PieceRow";
import { Screen, Waiting } from "../../src/startup/StartGate";
import { useTheme } from "../../src/theme";

type Brief = Insights["needs_price"][number];
type FamilyHex = Map<string, string | null>;

const outfitCount = (count: number) =>
  count === 1 ? "1 outfit" : `${count} outfits`;

/** What the wear log and the wardrobe say, as the website's /insights. */
export default function InsightsPage() {
  const router = useRouter();
  const insights = useInsights();
  if (insights.isError && !insights.data) {
    return (
      <Screen>
        <ErrorState
          title="Couldn't load your insights"
          message="Check your connection and try again."
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => void insights.refetch()}
            />
          }
        />
      </Screen>
    );
  }
  if (!insights.data) return <Waiting />;
  const data = insights.data;
  return (
    <ReferenceData>
      {(reference) => (
        <BackScreen
          back="Back"
          onBack={() =>
            router.canGoBack() ? router.back() : router.replace("/settings")
          }
        >
          <AppText variant="heading" accessibilityRole="header">
            Insights
          </AppText>
          {data.items === 0 ? (
            <EmptyState
              title="Nothing to show yet"
              message="Add what you own and log what you wear; this page fills in from there."
              action={
                <Button
                  label="Add an item"
                  onPress={() => router.push("/item/new")}
                />
              }
            />
          ) : (
            <Sections data={data} reference={reference} />
          )}
        </BackScreen>
      )}
    </ReferenceData>
  );
}

function Sections({
  data,
  reference,
}: {
  data: Insights;
  reference: Reference;
}) {
  const { space } = useTheme();
  const router = useRouter();
  const familyHex: FamilyHex = new Map(
    reference.color_families.map((c) => [c.id, c.hex]),
  );
  const toGo = data.needed_logs - data.logs;

  return (
    <>
      <AppText color="ink-soft">
        {`${data.items} ${data.items === 1 ? "item" : "items"} · ${data.logs} ${data.logs === 1 ? "day" : "days"} of wear logged · ${data.days_logged_30} in the last 30 days`}
      </AppText>
      {!data.enough && (
        <Alert>
          {`Log what you wear on ${toGo} more ${toGo === 1 ? "day" : "days"} to see your most and least worn pieces and the style you actually wear.`}
        </Alert>
      )}
      <ChallengeCard familyHex={familyHex} />

      {data.enough && (
        <>
          <WornCard
            title="Most worn"
            rows={data.most_worn}
            familyHex={familyHex}
          />
          <WornCard
            title="Least worn"
            detail="Among things you've had for a month or more."
            rows={data.least_worn}
            familyHex={familyHex}
          />
        </>
      )}
      <Section title="Days logged" detail="The last six months.">
        <MonthBars months={data.by_month} />
      </Section>
      <Section
        title="What you wear"
        detail="Pieces worn, by kind and by colour."
      >
        {data.by_group.length === 0 ? (
          <Note>Nothing logged yet.</Note>
        ) : (
          <>
            <Bars
              label="By kind"
              rows={data.by_group.map((row) => ({
                key: row.id,
                name: row.name,
                value: row.wears,
              }))}
            />
            <Bars
              label="By colour"
              rows={data.by_color.map((row) => ({
                key: row.id,
                name: row.name,
                value: row.wears,
                swatch: row.hex ?? null,
              }))}
            />
          </>
        )}
      </Section>

      <Heading
        title="Cost per wear"
        detail="The price you paid divided by the times you've worn it, for pieces with a price."
      />
      <Section title="Best value">
        {data.cheapest.length === 0 ? (
          <Note>Nothing with a price has been worn yet.</Note>
        ) : (
          <Costs rows={data.cheapest} familyHex={familyHex} />
        )}
      </Section>
      {data.dearest.length > 0 && (
        <Section title="Most per wear">
          <Costs rows={data.dearest} familyHex={familyHex} />
        </Section>
      )}
      {data.needs_price.length > 0 && (
        <Section
          title="Add a price"
          detail="Worn, but without a price, so there's no cost per wear."
        >
          {data.needs_price.map((item) => (
            <View key={item.id} style={{ alignItems: "flex-start" }}>
              <Row item={item} familyHex={familyHex} />
              <Button
                label="Add a price"
                accessibilityLabel={`Add a price for ${item.display_name}`}
                variant="secondary"
                onPress={() =>
                  router.push({
                    pathname: "/item/edit/[id]",
                    params: { id: item.id },
                  })
                }
              />
            </View>
          ))}
        </Section>
      )}

      {data.coverage === null ? (
        <>
          <Heading title="What your wardrobe can do" />
          <Alert>
            Choose the occasions you dress for (under Style in Settings, or your
            usual week in My Week) to see how many good outfits each piece makes
            and where your wardrobe is thin.
          </Alert>
          <Button
            label="Open Settings"
            variant="secondary"
            onPress={() => router.navigate("/settings")}
          />
        </>
      ) : (
        <>
          <Heading
            title="What your wardrobe can do"
            detail="Counted over everything you own except retired pieces, as if all of it were clean, for the occasions you dress for."
          />
          <Section
            title="Most versatile"
            detail="Good outfits each piece is part of."
          >
            {(data.versatile ?? []).map((row) => (
              <Row
                key={row.item.id}
                item={row.item}
                familyHex={familyHex}
                detail={outfitCount(row.outfits)}
              />
            ))}
          </Section>
          <Section
            title="Go with little"
            detail="In fewer than two good outfits, and what would help."
          >
            {(data.orphans ?? []).length === 0 ? (
              <Note>Every piece is part of at least two good outfits.</Note>
            ) : (
              (data.orphans ?? []).map((row) => (
                <View key={row.item.id}>
                  <Row
                    item={row.item}
                    familyHex={familyHex}
                    detail={outfitCount(row.outfits)}
                  />
                  <AppText variant="small">{row.rescue}</AppText>
                </View>
              ))
            )}
          </Section>
          <CoverageMap coverage={data.coverage} reference={reference} />
        </>
      )}

      {data.style && <Style style={data.style} familyHex={familyHex} />}

      <Heading
        title="Worth a second look"
        detail={
          data.declutter.length === 0
            ? "Nothing to suggest: everything has been worn in the last six months or goes into a couple of good outfits."
            : "Not worn in six months and part of almost no good outfits. Keep what you love; these are only suggestions."
        }
      />
      {data.declutter.length > 0 && (
        <View style={{ gap: space[1] }}>
          {data.declutter.map((row) => (
            <Row
              key={row.item.id}
              item={row.item}
              familyHex={familyHex}
              detail={`${
                row.last_worn_on
                  ? `Last worn ${dayPhrase(row.last_worn_on)}`
                  : `Not worn since you added it ${dayPhrase(row.added_on)}`
              } · in ${row.outfits} good ${row.outfits === 1 ? "outfit" : "outfits"}`}
            />
          ))}
        </View>
      )}
    </>
  );
}

function Heading({ title, detail }: { title: string; detail?: string }) {
  return (
    <View>
      <AppText variant="title" accessibilityRole="header">
        {title}
      </AppText>
      {detail && (
        <AppText variant="small" color="ink-soft">
          {detail}
        </AppText>
      )}
    </View>
  );
}

function Section({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: string;
  children: ReactNode;
}) {
  const { space } = useTheme();
  return (
    <Card style={{ gap: space[2] }}>
      <Heading title={title} detail={detail} />
      {children}
    </Card>
  );
}

function Note({ children }: { children: string }) {
  return (
    <AppText variant="small" color="ink-soft">
      {children}
    </AppText>
  );
}

/** One of the person's things with a fact under its name; it opens the item. */
function Row({
  item,
  familyHex,
  detail,
}: {
  item: Brief;
  familyHex: FamilyHex;
  detail?: string;
}) {
  const router = useRouter();
  return (
    <PieceRow
      name={item.display_name}
      piece={item}
      familyHex={familyHex}
      label={detail ? `${item.display_name}, ${detail}` : item.display_name}
      onPress={() =>
        router.push({ pathname: "/item/[id]", params: { id: item.id } })
      }
    >
      {detail && (
        <AppText variant="small" color="ink-soft">
          {detail}
        </AppText>
      )}
    </PieceRow>
  );
}

function WornCard({
  title,
  detail,
  rows,
  familyHex,
}: {
  title: string;
  detail?: string;
  rows: Insights["most_worn"];
  familyHex: FamilyHex;
}) {
  return (
    <Section title={title} detail={detail}>
      {rows.length === 0 && <Note>Nothing yet.</Note>}
      {rows.map((row) => (
        <Row
          key={row.item.id}
          item={row.item}
          familyHex={familyHex}
          detail={`${row.wears === 1 ? "1 wear" : `${row.wears} wears`}${row.last_worn_on ? `, last ${dayPhrase(row.last_worn_on)}` : ""}`}
        />
      ))}
    </Section>
  );
}

function Costs({
  rows,
  familyHex,
}: {
  rows: Insights["cheapest"];
  familyHex: FamilyHex;
}) {
  return rows.map((row) => (
    <Row
      key={row.item.id}
      item={row.item}
      familyHex={familyHex}
      detail={`${formatRupees(row.per_wear)} a wear (${formatRupees(row.price)} ÷ ${row.wears})`}
    />
  ));
}

function Style({
  style,
  familyHex,
}: {
  style: NonNullable<Insights["style"]>;
  familyHex: FamilyHex;
}) {
  return (
    <>
      <Heading
        title="The style you actually wear"
        detail={`From ${style.wears} wears of clothes and shoes.`}
      />
      <Section title="Your colours">
        <Bars
          label="Share of wears"
          rows={style.palette.slice(0, 6).map((row) => ({
            key: row.id,
            name: row.name,
            value: row.share,
            text: percent(row.share),
            swatch: row.hex ?? familyHex.get(row.id) ?? null,
          }))}
        />
      </Section>
      <Section title="How dressed up">
        <Bars
          label="Share of wears, casual to formal"
          rows={style.formality.map((row) => ({
            key: row.id,
            name: row.name,
            value: row.share,
            text: percent(row.share),
          }))}
        />
      </Section>
      {style.styles.length > 0 && (
        <Section title="Styles your wears match">
          {style.styles.slice(0, 6).map((row) => (
            <AppText key={row.id} variant="small">
              {`${row.name} · ${percent(row.share)}${row.chosen ? " · you chose it" : ""}`}
            </AppText>
          ))}
        </Section>
      )}
    </>
  );
}
