import { useState } from "react";
import { View } from "react-native";

import { problemFrom } from "../api/errors";
import { Alert, Button, TextField } from "../components";
import { AMOUNT_ERROR, MAX_RUPEES, rupeesToPaise } from "../lib/money";
import { useTheme } from "../theme";
import { NeedsOccasions } from "./NeedsOccasions";
import { needsOccasions } from "./shopping";

/** A budget and the button that works something out from it, with whatever went wrong. */
export function BudgetField({
  label,
  hint,
  initial = "",
  required = false,
  action,
  working,
  problem,
  onRun,
}: {
  label: string;
  hint?: string;
  initial?: string;
  required?: boolean;
  action: string;
  working: boolean;
  /** The last attempt's error, if it failed. */
  problem: unknown;
  /** In paise; null when it's left empty and may be. */
  onRun: (budget: number | null) => void;
}) {
  const { space } = useTheme();
  const [budget, setBudget] = useState(initial);
  const [error, setError] = useState<string | undefined>();

  function run() {
    // The keyboard's Done key isn't stopped by the button's spinner.
    if (working) return;
    const paise = rupeesToPaise(budget);
    if (paise === null && required) {
      setError("Enter a budget in rupees.");
      return;
    }
    if (paise !== null && (Number.isNaN(paise) || paise > MAX_RUPEES * 100)) {
      setError(AMOUNT_ERROR);
      return;
    }
    setError(undefined);
    onRun(paise);
  }

  return (
    <View style={{ gap: space[2] }}>
      <TextField
        label={label}
        testID="budget"
        hint={hint}
        error={error}
        value={budget}
        onChangeText={setBudget}
        onSubmitEditing={run}
        keyboardType="decimal-pad"
        returnKeyType="done"
        autoComplete="off"
      />
      <Button label={action} loading={working} onPress={run} />
      {needsOccasions(problem) ? (
        <NeedsOccasions />
      ) : problem ? (
        <Alert tone="error">{problemFrom(problem).message}</Alert>
      ) : null}
    </View>
  );
}
