import { useState } from "react";
import { Modal, Platform } from "react-native";

import {
  Alert,
  AppText,
  Button,
  RadioGroup,
  SheetContent,
} from "../components";
import {
  DISLIKE_REASONS,
  type DislikeReason,
  type Feedback,
  type Suggestion,
} from "./suggestions";

type Props = {
  suggestion: Suggestion;
  onClose: () => void;
  /** Sends the rating; answers what went wrong, or null. */
  onSend: (feedback: Feedback) => Promise<string | null>;
};

const REASONS = DISLIKE_REASONS.map(({ id, label }) => ({ value: id, label }));

/** What's wrong with it, if the person wants to say. Mounted only while it's open. */
export function DislikeSheet({ suggestion, onClose, onSend }: Props) {
  const [reason, setReason] = useState<DislikeReason | null>(null);
  const [piece, setPiece] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function send() {
    if (reason === "item" && !piece) {
      setError("Choose the piece you don't like.");
      return;
    }
    setError(null);
    setSending(true);
    const problem = await onSend({
      verdict: "dislike",
      reason,
      item_id: reason === "item" ? piece : null,
    });
    setSending(false);
    if (problem) setError(problem);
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
        title="What's wrong with it?"
        actions={
          <>
            {error && <Alert tone="error">{error}</Alert>}
            <Button
              label="Dislike"
              accessibilityLabel="Send dislike"
              loading={sending}
              onPress={() => void send()}
            />
            <Button label="Cancel" variant="secondary" onPress={onClose} />
          </>
        }
      >
        <AppText color="ink-soft">
          Optional. It helps WearWise suggest better next time.
        </AppText>
        <RadioGroup
          label="Reason"
          options={REASONS}
          value={reason}
          onChange={(value) => setReason(value as DislikeReason)}
        />
        {reason === "item" && (
          <>
            <AppText variant="label">Which piece?</AppText>
            <RadioGroup
              label="Which piece?"
              options={suggestion.pieces.map(({ item }) => ({
                value: item.id,
                label: item.display_name,
              }))}
              value={piece}
              onChange={setPiece}
            />
          </>
        )}
      </SheetContent>
    </Modal>
  );
}
