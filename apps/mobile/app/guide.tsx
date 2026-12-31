import { useRouter } from "expo-router";
import Check from "lucide-react-native/icons/check";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { AppText, Button, Card, ErrorState } from "../src/components";
import { BackScreen } from "../src/components/BackScreen";
import { SectionTabs } from "../src/components/SectionTabs";
import { type Guide, useGuide } from "../src/guide/guide";
import { ReferenceData } from "../src/outfits/ReferenceData";
import type { Reference } from "../src/profile/profile";
import { BrandNotes } from "../src/settings/BrandNotes";
import { Picture } from "../src/shopping/PieceRow";
import { StapleRow } from "../src/shopping/StapleRow";
import { Screen, Waiting } from "../src/startup/StartGate";
import { useTheme } from "../src/theme";

const TABS = [
  { value: "fabrics", label: "Fabrics" },
  { value: "styles", label: "Styles" },
  { value: "colours", label: "Colours" },
  { value: "brands", label: "Brands" },
] as const;
type Tab = (typeof TABS)[number]["value"];

/** Fabrics, styles, colour basics, and the person's brand notes, as the website's /guide. */
export default function StyleGuide() {
  const router = useRouter();
  const guide = useGuide();
  const [tab, setTab] = useState<Tab>("fabrics");
  if (guide.isError && !guide.data) {
    return (
      <Screen>
        <ErrorState
          title="Couldn't load the guide"
          message="Check your connection and try again."
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => void guide.refetch()}
            />
          }
        />
      </Screen>
    );
  }
  if (!guide.data) return <Waiting />;
  const found = guide.data;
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
              Style Guide
            </AppText>
            <AppText color="ink-soft">
              Fabrics, styles, and colour basics, and your own notes on brands.
            </AppText>
          </View>
          <SectionTabs
            label="Style Guide sections"
            tabs={TABS}
            value={tab}
            onChange={setTab}
          />
          {tab === "fabrics" ? (
            <Fabrics fabrics={found.fabrics} reference={reference} />
          ) : tab === "styles" ? (
            <Styles styles={found.styles} />
          ) : tab === "colours" ? (
            <Colours guide={found} />
          ) : (
            <>
              <AppText variant="small" color="ink-soft">
                Your own notes on how each brand fits, wears, and prices. The
                same notes are in Settings.
              </AppText>
              <BrandNotes />
            </>
          )}
        </BackScreen>
      )}
    </ReferenceData>
  );
}

function Fabrics({
  fabrics,
  reference,
}: {
  fabrics: Guide["fabrics"];
  reference: Reference;
}) {
  const { space } = useTheme();
  const seasons = new Map(reference.seasons.map((s) => [s.id, s.name]));
  return fabrics.map((fabric) => (
    <Card key={fabric.id} style={{ gap: space[2] }}>
      <View>
        <AppText variant="title" accessibilityRole="header">
          {fabric.name}
        </AppText>
        <AppText variant="small" color="ink-soft">
          {fabric.feel}
        </AppText>
      </View>
      {[
        [
          "Best in",
          fabric.seasons.length === 4
            ? "Any season"
            : fabric.seasons.map((s) => seasons.get(s) ?? s).join(", "),
        ],
        ["Care", fabric.care],
        ["On the label", fabric.label],
        ["Watch out", fabric.watch],
      ].map(([term, text]) => (
        <View key={term} accessible>
          <AppText variant="smallLabel">{term}</AppText>
          <AppText variant="small" color="ink-soft">
            {text}
          </AppText>
        </View>
      ))}
    </Card>
  ));
}

function Styles({ styles }: { styles: Guide["styles"] }) {
  return (
    <>
      <AppText variant="small" color="ink-soft">
        What each style is built on, and which of those staples you already
        have: something you own that&apos;s close enough to count.
      </AppText>
      {[
        ...styles.filter((style) => style.chosen),
        ...styles.filter((style) => !style.chosen),
      ].map((style) => (
        <StyleCard key={style.id} style={style} />
      ))}
    </>
  );
}

function StyleCard({ style }: { style: Guide["styles"][number] }) {
  const { colors, minTarget, space } = useTheme();
  const [open, setOpen] = useState(style.chosen);
  const Chevron = open ? ChevronUp : ChevronDown;
  const have = style.pieces.filter((piece) => piece.owned).length;
  return (
    <Card style={{ gap: space[2] }}>
      <View>
        <AppText variant="title" accessibilityRole="header">
          {style.name}
        </AppText>
        {style.chosen && <AppText variant="smallLabel">Your style</AppText>}
        <AppText variant="small" color="ink-soft">
          {style.description}
        </AppText>
      </View>
      <Swatches label="Colours" families={style.colors} />
      {style.fabrics.length > 0 && (
        <AppText variant="small">
          {`Fabrics: ${style.fabrics.join(", ")}`}
        </AppText>
      )}
      {style.pieces.length > 0 && (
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
          <AppText variant="smallLabel" style={{ flexShrink: 1 }}>
            {`You have ${have} of its ${style.pieces.length} staples`}
          </AppText>
          <Chevron size={16} color={colors["ink-soft"]} />
        </Pressable>
      )}
      {open &&
        style.pieces.map(({ staple, owned }) =>
          owned ? (
            <OwnedStaple
              key={staple.id}
              staple={staple}
              yours={owned.display_name}
            />
          ) : (
            <StapleRow key={staple.id} staple={staple} />
          ),
        )}
    </Card>
  );
}

function OwnedStaple({
  staple,
  yours,
}: {
  staple: Guide["styles"][number]["pieces"][number]["staple"];
  yours: string;
}) {
  const { colors, space } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${staple.name}: you have it, ${yours}`}
      style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}
    >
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
      <View style={{ flex: 1 }}>
        <AppText>{staple.name}</AppText>
        <View
          style={{ flexDirection: "row", alignItems: "center", gap: space[0] }}
        >
          <Check size={16} color={colors["ink-soft"]} />
          <AppText variant="small" color="ink-soft" style={{ flex: 1 }}>
            {yours}
          </AppText>
        </View>
      </View>
    </View>
  );
}

function Colours({ guide }: { guide: Guide }) {
  const { space } = useTheme();
  return guide.colour.map((entry) => (
    <Card key={entry.id} style={{ gap: space[2] }}>
      <AppText variant="title" accessibilityRole="header">
        {entry.title}
      </AppText>
      <AppText variant="small">{entry.text}</AppText>
      {entry.id === "neutrals" && <Swatches families={guide.neutrals} />}
    </Card>
  ));
}

/** Colours as small squares, each beside its name. */
function Swatches({
  label,
  families,
}: {
  label?: string;
  families: Guide["neutrals"];
}) {
  const { colors, space } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        columnGap: space[2],
        rowGap: space[0],
      }}
    >
      {label && (
        <AppText variant="small" color="ink-soft">
          {`${label}:`}
        </AppText>
      )}
      {families.map((family) => (
        <View
          key={family.id}
          style={{ flexDirection: "row", alignItems: "center", gap: space[0] }}
        >
          <View
            style={{
              width: 14,
              height: 14,
              borderRadius: 3,
              borderWidth: 1,
              borderColor: colors["line-strong"],
              backgroundColor: family.hex ?? undefined,
            }}
          />
          <AppText variant="small">{family.name}</AppText>
        </View>
      ))}
    </View>
  );
}
