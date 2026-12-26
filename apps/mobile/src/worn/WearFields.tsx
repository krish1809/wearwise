import { Select, TextField } from "../components";
import { isPastOrToday, todayIso } from "../lib/dates";
import type { Reference } from "../profile/profile";

export type WearDetails = { day: string; occasion: string; note: string };

/** What's wrong with the day as typed, before it's sent. */
export function dayProblem(day: string): Record<string, string> {
  return isPastOrToday(day.trim())
    ? {}
    : { worn_on: "Write a day up to today, as year-month-day." };
}

/** The details as the API takes them. */
export const wearBody = ({ day, occasion, note }: WearDetails) => ({
  worn_on: day.trim(),
  occasion_id: occasion || null,
  note: note.trim() || null,
});

type Props = {
  value: WearDetails;
  onChange: (value: WearDetails) => void;
  reference: Reference;
  errors?: Record<string, string>;
};

/** The day, occasion and note of a wear, for logging one and for changing it. */
export function WearFields({ value, onChange, reference, errors = {} }: Props) {
  return (
    <>
      <TextField
        label="Day"
        testID="wear-day"
        hint={`Year-month-day, like ${todayIso()}.`}
        error={errors.worn_on}
        value={value.day}
        onChangeText={(day) => onChange({ ...value, day })}
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        autoComplete="off"
        returnKeyType="done"
      />
      <Select
        label="Occasion (optional)"
        error={errors.occasion_id}
        options={[
          { value: "", label: "None" },
          ...reference.occasions.map((o) => ({ value: o.id, label: o.name })),
        ]}
        value={value.occasion}
        onChange={(occasion) => onChange({ ...value, occasion })}
      />
      <TextField
        label="Note (optional)"
        testID="wear-note"
        error={errors.note}
        value={value.note}
        onChangeText={(note) => onChange({ ...value, note })}
        maxLength={500}
        multiline
      />
    </>
  );
}
