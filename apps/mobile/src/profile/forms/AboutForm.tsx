import { useState } from "react";
import { View } from "react-native";

import { FilterChip, Fieldset, Select } from "../../components";
import { useTheme } from "../../theme";
import { toggle } from "../profile";
import { type ChosenPlace, PlaceSearch } from "./PlaceSearch";
import {
  type SectionFormProps,
  SectionFormFrame,
  useSectionSave,
} from "./SectionForm";

// The website's apps/web/lib/weather.ts MANUAL_WEATHER; the API accepts these four.
const MANUAL_WEATHER = [
  { value: "hot", label: "Hot" },
  { value: "mild", label: "Mild" },
  { value: "cold", label: "Cold" },
  { value: "rainy", label: "Rainy" },
] as const;
type ManualWeather = (typeof MANUAL_WEATHER)[number]["value"];
const BY_SEASON = "season";

/**
 * Which sections the person shops, their city (for the forecast), and what to assume when
 * there's no forecast.
 */
export function AboutForm({
  profile,
  reference,
  alsoSave,
  onSaved,
  actions,
}: SectionFormProps) {
  const { space } = useTheme();
  const [sections, setSections] = useState(profile.sections);
  const [place, setPlace] = useState<ChosenPlace | null>(
    profile.city
      ? {
          label: profile.city,
          latitude: profile.latitude,
          longitude: profile.longitude,
        }
      : null,
  );
  const [manual, setManual] = useState<string>(
    profile.manual_weather ?? BY_SEASON,
  );
  const { submit, saving, problem, apiError } = useSectionSave({
    alsoSave,
    onSaved,
  });

  const save = () =>
    void submit({
      sections,
      city: place?.label ?? null,
      latitude: place?.latitude ?? null,
      longitude: place?.longitude ?? null,
      manual_weather: manual === BY_SEASON ? null : (manual as ManualWeather),
    });

  return (
    <SectionFormFrame problem={problem} actions={actions({ saving, save })}>
      <Fieldset
        legend="Which sections do you shop?"
        hint="Choose both if you shop both. This only changes which categories come first."
        error={apiError("sections")}
      >
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[1] }}>
          {reference.sections.map((section) => (
            <FilterChip
              key={section.id}
              label={section.name}
              selected={sections.includes(section.id)}
              onPress={() => setSections(toggle(sections, section.id))}
            />
          ))}
        </View>
      </Fieldset>
      <PlaceSearch
        label="City"
        hint="For the weather forecast when WearWise suggests what to wear."
        value={place}
        onChange={setPlace}
        error={apiError("city")}
      />
      <Select
        label="When there's no forecast"
        value={manual}
        onChange={setManual}
        error={apiError("manual_weather")}
        options={[
          { value: BY_SEASON, label: "Go by the season" },
          ...MANUAL_WEATHER,
        ]}
      />
    </SectionFormFrame>
  );
}
