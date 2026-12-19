import { useState } from "react";
import { View } from "react-native";

import { FilterChip, Fieldset } from "../../components";
import { useTheme } from "../../theme";
import { toggle } from "../profile";
import {
  type SectionFormProps,
  SectionFormFrame,
  useSectionSave,
} from "./SectionForm";

/** The occasions the person dresses for most weeks. */
export function OccasionsForm({
  profile,
  reference,
  alsoSave,
  onSaved,
  actions,
}: SectionFormProps) {
  const { space } = useTheme();
  const [chosen, setChosen] = useState(profile.occasion_ids);
  const { submit, saving, problem, apiError } = useSectionSave({
    alsoSave,
    onSaved,
  });
  const save = () => void submit({ occasion_ids: chosen });

  return (
    <SectionFormFrame problem={problem} actions={actions({ saving, save })}>
      <Fieldset
        legend="What do you dress for?"
        hint="Choose any that come up most weeks."
        error={apiError("occasion_ids")}
      >
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[1] }}>
          {reference.occasions.map((occasion) => (
            <FilterChip
              key={occasion.id}
              label={occasion.name}
              selected={chosen.includes(occasion.id)}
              onPress={() => setChosen(toggle(chosen, occasion.id))}
            />
          ))}
        </View>
      </Fieldset>
    </SectionFormFrame>
  );
}
