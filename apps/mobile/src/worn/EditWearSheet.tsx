import { useState } from "react";
import { Modal, Platform } from "react-native";

import { type ApiProblem, problemFrom } from "../api/errors";
import { Alert, AppText, Button, SheetContent, toast } from "../components";
import { useStillOpen } from "../lib/useStillOpen";
import { useUpdateWearLog, type WearLog } from "../outfits/outfits";
import type { Reference } from "../profile/profile";
import { dayProblem, wearBody, WearFields } from "./WearFields";

type Props = { log: WearLog; reference: Reference; onClose: () => void };

/** Change when something was worn, what for, and the note. Mounted only while it's open. */
export function EditWearSheet({ log, reference, onClose }: Props) {
  const update = useUpdateWearLog(log.id);
  const stillOpen = useStillOpen();
  const [details, setDetails] = useState({
    day: log.worn_on,
    occasion: log.occasion_id ?? "",
    note: log.note ?? "",
  });
  const [problem, setProblem] = useState<ApiProblem | null>(null);

  async function save() {
    if (update.isPending) return;
    const fields = dayProblem(details.day);
    if (Object.keys(fields).length > 0) {
      setProblem({
        code: "invalid_input",
        message: "Check the highlighted fields.",
        fields,
      });
      return;
    }
    setProblem(null);
    try {
      await update.mutateAsync(wearBody(details));
    } catch (error) {
      if (!stillOpen())
        toast.error("Couldn't save that change to your wear log.");
      setProblem(problemFrom(error));
      return;
    }
    if (stillOpen()) onClose();
    toast.success("Wear log saved");
  }

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      onRequestClose={onClose}
    >
      <SheetContent
        title="Edit this wear"
        actions={
          <>
            {problem && <Alert tone="error">{problem.message}</Alert>}
            <Button
              label="Save"
              loading={update.isPending}
              onPress={() => void save()}
            />
            <Button label="Cancel" variant="secondary" onPress={onClose} />
          </>
        }
      >
        <AppText color="ink-soft">
          Change the day, the occasion, or the note.
        </AppText>
        <WearFields
          value={details}
          onChange={setDetails}
          reference={reference}
          errors={problem?.fields}
        />
      </SheetContent>
    </Modal>
  );
}
