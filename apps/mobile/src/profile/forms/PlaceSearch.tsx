import MapPin from "lucide-react-native/icons/map-pin";
import { useState } from "react";
import { View } from "react-native";

import { api } from "../../api/client";
import { ApiRequestError, problemFrom, readApiError } from "../../api/errors";
import {
  Alert,
  AppText,
  Button,
  Fieldset,
  RadioGroup,
  TextField,
} from "../../components";
import { useTheme } from "../../theme";

type Place = { label: string; latitude: number; longitude: number };

/** A chosen place: its label and coordinates, or a name typed but not matched to a place. */
export type ChosenPlace = {
  label: string;
  latitude: number | null;
  longitude: number | null;
};

async function searchPlaces(query: string): Promise<Place[]> {
  const { data, error } = await api.GET("/api/v1/places", {
    params: { query: { q: query } },
  });
  if (data !== undefined) return data;
  throw new ApiRequestError(readApiError(error));
}

type Props = {
  label: string;
  hint: string;
  value: ChosenPlace | null;
  onChange: (place: ChosenPlace | null) => void;
  /** Told when a chosen place is being changed: until another is picked, `value` is the old one. */
  onEditing?: (editing: boolean) => void;
  error?: string;
};

/**
 * Find a town by name and pick the right one from the matches, so the forecast comes from
 * the right place ("Hyderabad, Telangana, India", not the one in Pakistan). As on the website.
 */
export function PlaceSearch({
  label,
  hint,
  value,
  onChange,
  onEditing,
  error,
}: Props) {
  const { colors, space } = useTheme();
  const [editing, setIsEditing] = useState(value === null);
  const setEditing = (now: boolean) => {
    setIsEditing(now);
    onEditing?.(now);
  };
  const [query, setQuery] = useState(value?.label ?? "");
  const [results, setResults] = useState<Place[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  async function search() {
    const text = query.trim();
    if (text.length < 2) {
      setProblem("Type at least two letters of the town's name.");
      return;
    }
    setProblem(null);
    setSearching(true);
    try {
      const found = await searchPlaces(text);
      setResults(found);
      if (found.length === 0)
        setProblem("No places match that name. Check the spelling.");
    } catch (failure) {
      setProblem(problemFrom(failure).message);
    } finally {
      setSearching(false);
    }
  }

  if (!editing && value) {
    return (
      <View style={{ gap: space[1] }}>
        <AppText variant="smallLabel">{label}</AppText>
        <View
          style={{ flexDirection: "row", alignItems: "center", gap: space[1] }}
        >
          <MapPin size={16} color={colors["ink-soft"]} />
          <AppText style={{ flex: 1 }}>{value.label}</AppText>
        </View>
        <View style={{ flexDirection: "row", gap: space[2] }}>
          <Button
            label="Change"
            variant="secondary"
            onPress={() => {
              setEditing(true);
              setResults(null);
            }}
          />
          <Button
            label="Remove"
            variant="quiet"
            onPress={() => {
              onChange(null);
              setQuery("");
              setEditing(true);
            }}
          />
        </View>
        {value.latitude === null && (
          <AppText variant="small" color="ink-soft">
            Not matched to a place yet, so there&apos;s no forecast. Change it
            and choose from the results.
          </AppText>
        )}
        {error && (
          <AppText variant="small" color="skip">
            {error}
          </AppText>
        )}
      </View>
    );
  }

  return (
    <View style={{ gap: space[2] }}>
      <TextField
        label={label}
        hint={hint}
        error={error && !problem ? error : undefined}
        testID="place-name"
        value={query}
        onChangeText={setQuery}
        maxLength={100}
        autoComplete="postal-address-locality"
        textContentType="addressCity"
        returnKeyType="search"
        onSubmitEditing={() => void search()}
      />
      <View style={{ flexDirection: "row", gap: space[2] }}>
        <Button
          label="Find"
          variant="secondary"
          loading={searching}
          onPress={() => void search()}
        />
        {value && (
          <Button
            label="Cancel"
            variant="quiet"
            onPress={() => {
              setEditing(false);
              setResults(null);
              setProblem(null);
            }}
          />
        )}
      </View>
      {problem && <Alert tone="error">{problem}</Alert>}
      {results && results.length > 0 && (
        <Fieldset legend="Which one?">
          <RadioGroup
            label="Which one?"
            value={null}
            options={results.map((place, index) => ({
              value: String(index),
              label: place.label,
            }))}
            onChange={(index) => {
              const place = results[Number(index)];
              onChange({
                label: place.label,
                latitude: place.latitude,
                longitude: place.longitude,
              });
              setEditing(false);
              setResults(null);
            }}
          />
        </Fieldset>
      )}
    </View>
  );
}
