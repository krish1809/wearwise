import { useState } from "react";
import { Modal, Platform } from "react-native";

import { type ApiProblem, problemFrom } from "../api/errors";
import {
  Alert,
  AppText,
  Button,
  Select,
  SheetContent,
  TextField,
  toast,
} from "../components";
import { isTodayOrLater, todayIso } from "../lib/dates";
import { useStillOpen } from "../lib/useStillOpen";
import type { Reference } from "../profile/profile";
import { useCreateEvent } from "./week";

type Props = { reference: Reference; onClose: () => void };

/** A dated event with a dress code; it sets that day's occasion. Mounted only while it's open. */
export function EventSheet({ reference, onClose }: Props) {
  const [title, setTitle] = useState("");
  const [day, setDay] = useState(() => todayIso());
  const [occasion, setOccasion] = useState<string | null>(null);
  const [problem, setProblem] = useState<ApiProblem | null>(null);
  const create = useCreateEvent();
  const stillOpen = useStillOpen();

  async function save() {
    if (create.isPending) return;
    const fields: Record<string, string> = {};
    if (!title.trim()) fields.title = "Give the event a name.";
    if (!isTodayOrLater(day.trim()))
      fields.day = "Write a day from today on, as year-month-day.";
    if (!occasion) fields.occasion_id = "Choose how dressy it is.";
    if (!occasion || Object.keys(fields).length > 0) {
      setProblem({
        code: "invalid_input",
        message: "Check the highlighted fields.",
        fields,
      });
      return;
    }
    setProblem(null);
    try {
      await create.mutateAsync({
        day: day.trim(),
        title: title.trim(),
        occasion_id: occasion,
      });
    } catch (error) {
      if (!stillOpen()) toast.error("Couldn't add the event.");
      setProblem(problemFrom(error));
      return;
    }
    if (stillOpen()) onClose();
    toast.success("Event added");
  }

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      onRequestClose={onClose}
    >
      <SheetContent
        title="Add an event"
        actions={
          <>
            {problem && <Alert tone="error">{problem.message}</Alert>}
            <Button
              label="Add event"
              loading={create.isPending}
              onPress={() => void save()}
            />
            <Button label="Cancel" variant="secondary" onPress={onClose} />
          </>
        }
      >
        <AppText color="ink-soft">
          A wedding, an interview, a trip to see family: the plan dresses that
          day for it.
        </AppText>
        <TextField
          label="Name"
          testID="event-name"
          value={title}
          onChangeText={setTitle}
          maxLength={100}
          autoComplete="off"
          returnKeyType="done"
          error={problem?.fields.title}
        />
        <TextField
          label="Day"
          testID="event-day"
          hint={`Year-month-day, like ${todayIso()}.`}
          value={day}
          onChangeText={setDay}
          keyboardType="numbers-and-punctuation"
          autoComplete="off"
          returnKeyType="done"
          error={problem?.fields.day}
        />
        <Select
          label="Occasion"
          placeholder="Choose an occasion"
          options={reference.occasions.map((o) => ({
            value: o.id,
            label: o.name,
          }))}
          value={occasion}
          onChange={setOccasion}
          error={problem?.fields.occasion_id}
        />
      </SheetContent>
    </Modal>
  );
}
