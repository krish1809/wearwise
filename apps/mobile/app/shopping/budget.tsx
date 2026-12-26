import { useRouter } from "expo-router";
import { View } from "react-native";

import { AppText, Button, Card } from "../../src/components";
import { BackScreen } from "../../src/components/BackScreen";
import { formatRupees, paiseToRupeesText } from "../../src/lib/money";
import type { Reference } from "../../src/profile/profile";
import { BudgetField } from "../../src/shopping/BudgetField";
import { PieceRow } from "../../src/shopping/PieceRow";
import { type Candidate, useSplit } from "../../src/shopping/shopping";
import { useTheme } from "../../src/theme";
import { ItemFormData } from "../../src/wardrobe/ItemFormData";

/** Which things on the list to buy within a budget, as the website's /shopping/budget. */
export default function SplitBudget() {
  const router = useRouter();
  const split = useSplit();
  const result = split.data;
  const count = result?.chosen.length ?? 0;
  return (
    <ItemFormData>
      {({ reference, profile }) => (
        <BackScreen
          back="Shopping"
          onBack={() =>
            router.canGoBack() ? router.back() : router.replace("/shopping")
          }
        >
          <View>
            <AppText variant="heading" accessibilityRole="header">
              Split a budget
            </AppText>
            <AppText color="ink-soft">
              Which things on your list to buy for the most new outfits where
              you&apos;re short, without going over. They&apos;re weighed
              together, since a shirt and trousers can make outfits neither
              makes alone.
            </AppText>
          </View>
          <BudgetField
            label="Budget, in rupees"
            initial={paiseToRupeesText(profile.budget_monthly)}
            required
            action="Work it out"
            working={split.isPending}
            problem={split.error}
            onRun={(budget) => budget !== null && split.mutate(budget)}
          />
          {result && (
            <>
              <Group
                title={
                  count === 0
                    ? "Nothing to buy within this budget"
                    : `Buy ${count === 1 ? "this" : `these ${count}`}`
                }
                detail={`${
                  count === 0
                    ? "Nothing on your list that fits the budget adds a good outfit where you're short."
                    : `${formatRupees(result.spent)} of ${formatRupees(result.budget)}.`
                }${result.exhaustive ? "" : " With this many things, it's a quick pick rather than every combination."}`}
                rows={result.chosen}
                reference={reference}
              />
              {result.left.length > 0 && (
                <Group
                  title="Not this time"
                  detail="Over the budget with the others, or adding less."
                  rows={result.left}
                  reference={reference}
                />
              )}
              {result.unpriced.length > 0 && (
                <Group
                  title="Without a price"
                  detail="Add a price to weigh these too."
                  rows={result.unpriced}
                  reference={reference}
                  unpriced
                />
              )}
            </>
          )}
        </BackScreen>
      )}
    </ItemFormData>
  );
}

function Group({
  title,
  detail,
  rows,
  reference,
  unpriced = false,
}: {
  title: string;
  detail: string;
  rows: Candidate[];
  reference: Reference;
  unpriced?: boolean;
}) {
  const { space } = useTheme();
  const router = useRouter();
  const familyHex = new Map(reference.color_families.map((c) => [c.id, c.hex]));
  return (
    <Card style={{ gap: space[2] }}>
      <AppText variant="title" accessibilityRole="header">
        {title}
      </AppText>
      <AppText variant="small" color="ink-soft">
        {detail}
      </AppText>
      {rows.map((row) => {
        const params = { id: row.id };
        const price = row.price === null ? null : formatRupees(row.price);
        return (
          <View key={row.id}>
            <PieceRow
              name={row.display_name}
              piece={row}
              familyHex={familyHex}
              label={[row.display_name, price].filter(Boolean).join(", ")}
              onPress={() =>
                router.push({ pathname: "/shopping/[id]", params })
              }
            >
              {price && (
                <AppText variant="small" color="ink-soft">
                  {price}
                </AppText>
              )}
            </PieceRow>
            {unpriced && (
              <View style={{ alignItems: "flex-start" }}>
                <Button
                  label="Add a price"
                  accessibilityLabel={`Add a price for ${row.display_name}`}
                  variant="secondary"
                  onPress={() =>
                    router.push({ pathname: "/shopping/edit/[id]", params })
                  }
                />
              </View>
            )}
          </View>
        );
      })}
    </Card>
  );
}
