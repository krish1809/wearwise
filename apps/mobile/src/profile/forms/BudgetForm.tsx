import { useState } from "react";
import { View } from "react-native";

import { AppText, Fieldset, TextField } from "../../components";
import {
  AMOUNT_ERROR,
  MAX_RUPEES,
  paiseToRupeesText,
  rupeesToPaise,
} from "../../lib/money";
import { useTheme } from "../../theme";
import {
  type SectionFormProps,
  SectionFormFrame,
  useSectionSave,
} from "./SectionForm";

const MONTHLY = "monthly";

/** A monthly clothing budget, and what the person usually pays for one piece in each group. */
export function BudgetForm({
  profile,
  reference,
  alsoSave,
  onSaved,
  actions,
}: SectionFormProps) {
  const { space } = useTheme();
  const [monthly, setMonthly] = useState(
    paiseToRupeesText(profile.budget_monthly),
  );
  const [perGroup, setPerGroup] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      reference.category_groups.map((group) => [
        group.id,
        paiseToRupeesText(profile.category_budgets[group.id]),
      ]),
    ),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { submit, saving, problem, apiError } = useSectionSave({
    alsoSave,
    onSaved,
  });

  function save() {
    const found: Record<string, string> = {};
    const amount = (key: string, text: string): number | null => {
      const paise = rupeesToPaise(text);
      if (paise !== null && (Number.isNaN(paise) || paise > MAX_RUPEES * 100))
        found[key] = AMOUNT_ERROR;
      return paise;
    };
    const budget = amount(MONTHLY, monthly);
    const groups: Record<string, number> = {};
    for (const [id, text] of Object.entries(perGroup)) {
      const paise = amount(id, text);
      if (paise !== null && !Number.isNaN(paise)) groups[id] = paise;
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    void submit({ budget_monthly: budget, category_budgets: groups });
  }

  return (
    <SectionFormFrame
      problem={problem}
      hasErrors={Object.keys(errors).length > 0}
      actions={actions({ saving, save })}
    >
      <AppText color="ink-soft">
        WearWise will keep shopping suggestions inside these amounts. Leave any
        of them blank if you&apos;d rather not say.
      </AppText>
      <TextField
        label="Monthly clothing budget, in rupees (₹)"
        error={errors[MONTHLY] ?? apiError("budget_monthly")}
        value={monthly}
        onChangeText={setMonthly}
        keyboardType="decimal-pad"
        autoComplete="off"
      />
      <Fieldset
        legend="What you usually pay for one piece, in rupees (₹)"
        hint="For example, a typical shirt under Tops."
      >
        <View style={{ gap: space[3] }}>
          {reference.category_groups.map((group) => (
            <TextField
              key={group.id}
              label={group.name}
              error={
                errors[group.id] ?? apiError(`category_budgets.${group.id}`)
              }
              value={perGroup[group.id]}
              onChangeText={(value) =>
                setPerGroup({ ...perGroup, [group.id]: value })
              }
              keyboardType="decimal-pad"
              autoComplete="off"
            />
          ))}
        </View>
      </Fieldset>
    </SectionFormFrame>
  );
}
