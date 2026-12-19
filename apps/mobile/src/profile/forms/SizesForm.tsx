import { useState } from "react";
import { View } from "react-native";

import {
  AppText,
  Fieldset,
  RadioGroup,
  Select,
  TextField,
} from "../../components";
import { useTheme } from "../../theme";
import type { ProfileChanges } from "../profile";
import {
  type SectionFormProps,
  SectionFormFrame,
  useSectionSave,
} from "./SectionForm";

const GARMENTS = [
  { key: "top", name: "Tops", example: "For example M, or 40" },
  { key: "bottom", name: "Bottoms", example: "For example 32, or M" },
  { key: "shoe", name: "Shoes", example: "For example 9" },
] as const;

type Garment = (typeof GARMENTS)[number]["key"];
type SizeDraft = { label: string; system: string };

const NO_PREFERENCE = "none";
const ANY_SYSTEM = "any";

/** Usual sizes, as written on the label, and how the person likes clothes to fit. */
export function SizesForm({
  profile,
  reference,
  alsoSave,
  onSaved,
  actions,
}: SectionFormProps) {
  const { space } = useTheme();
  const [sizes, setSizes] = useState<Record<Garment, SizeDraft>>(() => ({
    top: draftFrom(profile.sizes.top),
    bottom: draftFrom(profile.sizes.bottom),
    shoe: draftFrom(profile.sizes.shoe),
  }));
  const [fit, setFit] = useState(profile.fit_preference ?? NO_PREFERENCE);
  const [errors, setErrors] = useState<Partial<Record<Garment, string>>>({});
  const { submit, saving, problem, apiError } = useSectionSave({
    alsoSave,
    onSaved,
  });

  function save() {
    const found: Partial<Record<Garment, string>> = {};
    const changes: NonNullable<ProfileChanges["sizes"]> = {};
    for (const { key } of GARMENTS) {
      const label = sizes[key].label.trim();
      const system =
        sizes[key].system === ANY_SYSTEM ? null : sizes[key].system;
      if (!label && system) {
        found[key] = "Enter a size, or set the sizing system back to Any.";
      } else if (label) {
        changes[key] = { label, system };
      }
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    void submit({
      sizes: changes,
      fit_preference: fit === NO_PREFERENCE ? null : fit,
    });
  }

  const systems = [
    { value: ANY_SYSTEM, label: "Any" },
    ...reference.sizing_systems.map((system) => ({
      value: system.id,
      label: system.name,
    })),
  ];

  return (
    <SectionFormFrame
      problem={problem}
      hasErrors={Object.keys(errors).length > 0}
      actions={actions({ saving, save })}
    >
      <AppText color="ink-soft">
        Write sizes as they appear on the label. They vary by brand, so keep any
        differences in Brand notes in Settings.
      </AppText>
      {GARMENTS.map(({ key, name, example }) => (
        <Fieldset key={key} legend={name}>
          <View style={{ flexDirection: "row", gap: space[2] }}>
            <View style={{ flex: 1 }}>
              <TextField
                label="Size"
                hint={example}
                error={errors[key] ?? apiError(`sizes.${key}.label`)}
                value={sizes[key].label}
                onChangeText={(label) =>
                  setSizes({ ...sizes, [key]: { ...sizes[key], label } })
                }
                maxLength={20}
                autoCapitalize="characters"
                autoCorrect={false}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Select
                label="Sizing system"
                value={sizes[key].system}
                onChange={(system) =>
                  setSizes({ ...sizes, [key]: { ...sizes[key], system } })
                }
                error={apiError(`sizes.${key}.system`)}
                options={systems}
              />
            </View>
          </View>
        </Fieldset>
      ))}
      <Fieldset
        legend="How do you like clothes to fit?"
        error={apiError("fit_preference")}
      >
        <RadioGroup
          label="How do you like clothes to fit?"
          value={fit}
          onChange={setFit}
          options={[
            ...reference.fits.map((option) => ({
              value: option.id,
              label: option.name,
            })),
            { value: NO_PREFERENCE, label: "No preference" },
          ]}
        />
      </Fieldset>
    </SectionFormFrame>
  );
}

function draftFrom(
  size: { label: string; system?: string | null } | null | undefined,
): SizeDraft {
  return { label: size?.label ?? "", system: size?.system ?? ANY_SYSTEM };
}
