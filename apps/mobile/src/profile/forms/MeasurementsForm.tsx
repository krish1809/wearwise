import { useState } from "react";
import { View } from "react-native";

import {
  AppText,
  Button,
  Fieldset,
  RadioGroup,
  TextField,
} from "../../components";
import {
  fromCm,
  parseNumber,
  rangeIn,
  toCm,
  type Units,
} from "../../lib/units";
import { useTheme } from "../../theme";
import type { Profile } from "../profile";
import {
  type SectionFormProps,
  SectionFormFrame,
  useSectionSave,
} from "./SectionForm";

// The ranges match the backend's (backend/app/api/profile.py), in cm.
const MEASUREMENTS = [
  { key: "height", label: "Height", range: [50, 250], always: true },
  { key: "chest", label: "Chest or bust", range: [50, 200], always: true },
  { key: "waist", label: "Waist", range: [40, 200], always: true },
  { key: "hips", label: "Hips", range: [50, 200], always: false },
  { key: "shoulder", label: "Shoulder width", range: [25, 80], always: false },
  { key: "inseam", label: "Inside leg", range: [40, 120], always: false },
] as const;

type Key = (typeof MEASUREMENTS)[number]["key"];

function stored(profile: Profile, key: Key): number | null {
  if (key === "height") return profile.height_cm;
  return profile.measurements[key] ?? null;
}

function shown(cm: number | null, units: Units): string {
  return cm === null ? "" : String(fromCm(cm, units));
}

function isAlwaysShown(key: Key): boolean {
  return MEASUREMENTS.some((m) => m.key === key && m.always);
}

/**
 * Body measurements. They are saved in cm. Switching to inches changes only what is shown:
 * a value the person didn't edit is saved exactly as it was, not converted there and back.
 */
export function MeasurementsForm({
  profile,
  alsoSave,
  onSaved,
  actions,
}: SectionFormProps) {
  const { space } = useTheme();
  const [units, setUnits] = useState<Units>(profile.units);
  const [text, setText] = useState<Record<Key, string>>(
    () =>
      Object.fromEntries(
        MEASUREMENTS.map(({ key }) => [
          key,
          shown(stored(profile, key), profile.units),
        ]),
      ) as Record<Key, string>,
  );
  const [edited, setEdited] = useState<Set<Key>>(() => new Set());
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [showAll, setShowAll] = useState(() =>
    MEASUREMENTS.some(({ key, always }) => !always && stored(profile, key)),
  );
  const { submit, saving, problem, apiError } = useSectionSave({
    alsoSave,
    onSaved,
  });

  function changeUnits(next: Units) {
    setText(
      Object.fromEntries(
        MEASUREMENTS.map(({ key }) => {
          if (!edited.has(key)) return [key, shown(stored(profile, key), next)];
          const value = parseNumber(text[key]);
          if (value === null || Number.isNaN(value)) return [key, text[key]];
          return [key, String(fromCm(toCm(value, units), next))];
        }),
      ) as Record<Key, string>,
    );
    setUnits(next);
    setErrors({});
  }

  function save() {
    const found: Partial<Record<Key, string>> = {};
    const cm: Partial<Record<Key, number | null>> = {};
    for (const { key, range } of MEASUREMENTS) {
      if (!edited.has(key)) {
        cm[key] = stored(profile, key);
        continue;
      }
      const value = parseNumber(text[key]);
      const [low, high] = rangeIn(range, units);
      if (
        value !== null &&
        (Number.isNaN(value) || value < low || value > high)
      ) {
        found[key] = `Enter a number between ${low} and ${high} ${units}.`;
      } else {
        cm[key] = value === null ? null : toCm(value, units);
      }
    }
    setErrors(found);
    if (Object.keys(found).length > 0) {
      if (Object.keys(found).some((key) => !isAlwaysShown(key as Key)))
        setShowAll(true);
      return;
    }
    const { height, ...body } = cm;
    void submit({ units, height_cm: height ?? null, measurements: body });
  }

  const unitName = units === "cm" ? "cm" : "inches";

  return (
    <SectionFormFrame
      problem={problem}
      hasErrors={Object.keys(errors).length > 0}
      actions={actions({ saving, save })}
    >
      <AppText color="ink-soft">
        All optional. Measure over light clothing. Your measurements stay
        private to your account, and you can change or delete them any time.
      </AppText>
      <Fieldset legend="Units">
        <RadioGroup
          label="Units"
          row
          value={units}
          onChange={(value) => changeUnits(value as Units)}
          options={[
            { value: "cm", label: "Centimetres" },
            { value: "in", label: "Inches" },
          ]}
        />
      </Fieldset>
      <View style={{ gap: space[3] }}>
        {MEASUREMENTS.filter(({ always }) => always || showAll).map(
          ({ key, label }) => (
            <TextField
              key={key}
              label={`${label} (${unitName})`}
              error={
                errors[key] ??
                apiError(key === "height" ? "height_cm" : `measurements.${key}`)
              }
              value={text[key]}
              onChangeText={(value) => {
                setText({ ...text, [key]: value });
                setEdited(new Set(edited).add(key));
              }}
              keyboardType="decimal-pad"
              autoComplete="off"
            />
          ),
        )}
      </View>
      {!showAll && (
        <View style={{ alignSelf: "flex-start" }}>
          <Button
            label="More measurements"
            variant="quiet"
            onPress={() => setShowAll(true)}
          />
        </View>
      )}
    </SectionFormFrame>
  );
}
