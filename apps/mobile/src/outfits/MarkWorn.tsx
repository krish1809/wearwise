import Check from "lucide-react-native/icons/check";
import { useState } from "react";
import { Modal, Platform, View } from "react-native";

import { problemFrom } from "../api/errors";
import { AppText, Button, SheetContent, TextField, toast } from "../components";
import { dayPhrase, isPastOrToday, todayIso, yesterdayIso } from "../lib/dates";
import { useStillOpen } from "../lib/useStillOpen";
import { useTheme } from "../theme";
import { useLogWear } from "./outfits";

/** "I wore this today" in one tap, and another day through a small sheet. */
export function MarkWorn({
  what,
  wornToday,
}: {
  /** A saved outfit, or items on their own. */
  what: { outfit_id: string } | { item_ids: string[] };
  wornToday: boolean;
}) {
  const { colors, space } = useTheme();
  const log = useLogWear();
  const [choosing, setChoosing] = useState(false);

  async function mark(day: string): Promise<string | null> {
    // The API would count an item twice for one day.
    if (wornToday && day === todayIso()) return "Already marked as worn today.";
    try {
      await log.mutateAsync({ worn_on: day, ...what });
      toast.success(`Marked as worn ${dayPhrase(day)}`);
      return null;
    } catch (error) {
      const { fields, message } = problemFrom(error);
      return fields.worn_on ?? message;
    }
  }

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
      <Button
        label={wornToday ? "Worn today" : "I wore this today"}
        icon={
          wornToday ? <Check size={20} color={colors["on-ink"]} /> : undefined
        }
        disabled={wornToday}
        loading={log.isPending && !choosing}
        onPress={() =>
          void mark(todayIso()).then((problem) => {
            if (problem) toast.error(problem);
          })
        }
      />
      <Button
        label="Another day"
        variant="secondary"
        onPress={() => setChoosing(true)}
      />
      {choosing && (
        <AnotherDay
          first={wornToday ? yesterdayIso() : todayIso()}
          onMark={mark}
          onClose={() => setChoosing(false)}
        />
      )}
    </View>
  );
}

function AnotherDay({
  first,
  onMark,
  onClose,
}: {
  /** The day filled in to begin with. */
  first: string;
  onMark: (day: string) => Promise<string | null>;
  onClose: () => void;
}) {
  const [day, setDay] = useState(first);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const stillOpen = useStillOpen();

  async function save() {
    if (saving) return;
    if (!isPastOrToday(day.trim())) {
      setError("Write a day up to today, as year-month-day.");
      return;
    }
    setError(null);
    setSaving(true);
    const problem = await onMark(day.trim());
    setSaving(false);
    if (!stillOpen()) {
      if (problem) toast.error(problem);
    } else if (problem) setError(problem);
    else onClose();
  }

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      onRequestClose={onClose}
    >
      <SheetContent
        title="When did you wear it?"
        actions={
          <>
            <Button
              label="Mark as worn"
              loading={saving}
              onPress={() => void save()}
            />
            <Button label="Cancel" variant="secondary" onPress={onClose} />
          </>
        }
      >
        <AppText color="ink-soft">
          Logging an earlier day counts the wear for that day.
        </AppText>
        <TextField
          label="Day"
          testID="worn-day"
          hint={`Year-month-day, like ${todayIso()}.`}
          error={error ?? undefined}
          value={day}
          onChangeText={setDay}
          keyboardType="numbers-and-punctuation"
          autoComplete="off"
          returnKeyType="done"
          onSubmitEditing={() => void save()}
        />
      </SheetContent>
    </Modal>
  );
}
