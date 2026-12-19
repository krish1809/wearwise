import Check from "lucide-react-native/icons/check";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { AppText, FilterChip, Fieldset } from "../../components";
import { useTheme } from "../../theme";
import { type ColorFamily, toggle } from "../profile";
import {
  type SectionFormProps,
  SectionFormFrame,
  useSectionSave,
} from "./SectionForm";

/** Styles the person likes, and colours they love or avoid. */
export function StyleForm({
  profile,
  reference,
  alsoSave,
  onSaved,
  actions,
}: SectionFormProps) {
  const { colors, radius, space } = useTheme();
  const [styles, setStyles] = useState(profile.style_profile_ids);
  const [loved, setLoved] = useState(profile.preferred_colors);
  const [avoided, setAvoided] = useState(profile.avoided_colors);
  const { submit, saving, problem, apiError } = useSectionSave({
    alsoSave,
    onSaved,
  });
  const hexOf = new Map(reference.color_families.map((c) => [c.id, c.hex]));

  // A colour can be loved or avoided, not both: choosing it in one list takes it out of the other.
  function chooseLoved(id: string) {
    setLoved(toggle(loved, id));
    setAvoided(avoided.filter((existing) => existing !== id));
  }
  function chooseAvoided(id: string) {
    setAvoided(toggle(avoided, id));
    setLoved(loved.filter((existing) => existing !== id));
  }

  const save = () =>
    void submit({
      style_profile_ids: styles,
      preferred_colors: loved,
      avoided_colors: avoided,
    });

  return (
    <SectionFormFrame problem={problem} actions={actions({ saving, save })}>
      <Fieldset
        legend="Styles you like"
        hint="Choose any number, or none."
        error={apiError("style_profile_ids")}
      >
        <View style={{ gap: space[2] }}>
          {reference.style_profiles.map((style) => {
            const selected = styles.includes(style.id);
            return (
              <Pressable
                key={style.id}
                accessibilityRole="togglebutton"
                accessibilityLabel={`${style.name}. ${style.description}`}
                accessibilityState={{ checked: selected }}
                onPress={() => setStyles(toggle(styles, style.id))}
                style={({ pressed }) => ({
                  gap: space[1],
                  padding: space[3],
                  borderRadius: radius.card,
                  borderWidth: selected ? 2 : 1,
                  borderColor: selected ? colors.denim : colors.line,
                  backgroundColor: pressed ? colors.tile : colors.surface,
                })}
              >
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <AppText variant="label">{style.name}</AppText>
                  {selected && <Check size={20} color={colors.denim} />}
                </View>
                <AppText variant="small" color="ink-soft">
                  {style.description}
                </AppText>
                <View
                  style={{ flexDirection: "row", gap: 6, marginTop: space[0] }}
                >
                  {style.palette.slice(0, 6).map((id) => (
                    <View
                      key={id}
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: 8,
                        backgroundColor: hexOf.get(id) ?? colors.tile,
                        borderWidth: 1,
                        borderColor: colors["line-strong"],
                      }}
                    />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      </Fieldset>
      <ColourChoices
        legend="Colours you love"
        colours={reference.color_families}
        chosen={loved}
        onChoose={chooseLoved}
        error={apiError("preferred_colors")}
      />
      <ColourChoices
        legend="Colours you avoid"
        colours={reference.color_families}
        chosen={avoided}
        onChoose={chooseAvoided}
        error={apiError("avoided_colors")}
      />
    </SectionFormFrame>
  );
}

function ColourChoices({
  legend,
  colours,
  chosen,
  onChoose,
  error,
}: {
  legend: string;
  colours: ColorFamily[];
  chosen: string[];
  onChoose: (id: string) => void;
  error?: string;
}) {
  const { space } = useTheme();
  return (
    <Fieldset legend={legend} error={error}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[1] }}>
        {colours.map((colour) => (
          <FilterChip
            key={colour.id}
            label={colour.name}
            swatch={colour.hex}
            selected={chosen.includes(colour.id)}
            onPress={() => onChoose(colour.id)}
          />
        ))}
      </View>
    </Fieldset>
  );
}
