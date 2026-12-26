import { useRouter } from "expo-router";
import { View } from "react-native";

import { Alert, AppText, Card } from "../../src/components";
import { BackScreen } from "../../src/components/BackScreen";
import { formatRupees } from "../../src/lib/money";
import { BudgetField } from "../../src/shopping/BudgetField";
import { type CapsulePlan, useCapsule } from "../../src/shopping/shopping";
import { StapleRow } from "../../src/shopping/StapleRow";
import { useTheme } from "../../src/theme";

const STAGE_NAMES = ["First", "Next", "Then", "After that"];

/** A shopping plan in stages, best first, as the website's /shopping/plan. */
export default function StarterPlan() {
  const router = useRouter();
  const capsule = useCapsule();
  return (
    <BackScreen
      back="Shopping"
      onBack={() =>
        router.canGoBack() ? router.back() : router.replace("/shopping")
      }
    >
      <View>
        <AppText variant="heading" accessibilityRole="header">
          Plan a starter wardrobe
        </AppText>
        <AppText color="ink-soft">
          Each step is the staple that adds the most good outfits for the
          occasions you dress for, given what you have and the steps before it.
          With nothing to build on, the first step is a whole outfit.
        </AppText>
      </View>
      <BudgetField
        label="Budget, in rupees (optional)"
        hint="Left empty, the plan goes by count alone."
        action="Plan it"
        working={capsule.isPending}
        problem={capsule.error}
        onRun={(budget) => capsule.mutate(budget)}
      />
      {capsule.data && <Plan plan={capsule.data} />}
    </BackScreen>
  );
}

function Plan({ plan }: { plan: CapsulePlan }) {
  const { space } = useTheme();
  const stages = [...new Set(plan.steps.map((step) => step.stage))];
  const count = plan.steps.reduce((n, step) => n + step.staples.length, 0);
  const cost =
    plan.total === null
      ? ""
      : `, about ${formatRupees(plan.total)} at your usual spend${plan.budget === null ? "" : ` (budget ${formatRupees(plan.budget)})`}`;
  return (
    <>
      {plan.budget !== null && plan.unpriced_groups.length > 0 && (
        <Alert>
          {`No usual spend is set for ${plan.unpriced_groups.map((g) => g.name.toLowerCase()).join(", ")}, so those staples couldn't be costed and are left out. Set it in Settings, under Budget.`}
        </Alert>
      )}
      <AppText color="ink-soft" accessibilityLiveRegion="polite">
        {plan.steps.length === 0
          ? `Nothing to add: every occasion and season you dress for already has plenty of good outfits${plan.budget === null ? "" : ", or nothing fits the budget"}.`
          : `${count} ${count === 1 ? "piece" : "pieces"}${cost}. Costs are your own usual spend for each kind of clothing, not prices.`}
      </AppText>
      {stages.map((stage) => (
        <View key={stage} style={{ gap: space[2] }}>
          <AppText variant="title" accessibilityRole="header">
            {STAGE_NAMES[stage - 1] ?? `Stage ${stage}`}
          </AppText>
          {plan.steps
            .filter((step) => step.stage === stage)
            .map((step) => (
              <Card
                key={step.staples.map((staple) => staple.id).join("+")}
                style={{ gap: space[2] }}
              >
                {step.staples.length > 1 && (
                  <AppText variant="smallLabel">
                    Together, a first outfit
                  </AppText>
                )}
                {step.staples.map((staple) => (
                  <StapleRow key={staple.id} staple={staple} cost />
                ))}
              </Card>
            ))}
        </View>
      ))}
    </>
  );
}
