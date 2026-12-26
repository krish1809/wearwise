import { useState } from "react";
import { Modal, Platform } from "react-native";

import { problemFrom } from "../api/errors";
import {
  Alert,
  AppText,
  Button,
  SheetContent,
  TextField,
  toast,
} from "../components";
import { isPastOrToday, todayIso } from "../lib/dates";
import {
  AMOUNT_ERROR,
  MAX_RUPEES,
  paiseToRupeesText,
  rupeesToPaise,
} from "../lib/money";
import { useStillOpen } from "../lib/useStillOpen";
import { type Candidate, usePurchase } from "./shopping";

/** "I bought it": it becomes an item in the wardrobe. Mounted only while it's open. */
export function PurchaseSheet({
  candidate,
  onClose,
  onBought,
}: {
  candidate: Candidate;
  onClose: () => void;
  onBought: (itemId: string) => void;
}) {
  const purchase = usePurchase(candidate.id);
  const stillOpen = useStillOpen();
  const [price, setPrice] = useState(paiseToRupeesText(candidate.price));
  const [day, setDay] = useState(todayIso());
  const [size, setSize] = useState(candidate.size_label ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);

  async function confirm() {
    const paid = rupeesToPaise(price);
    const bought = day.trim();
    const found: Record<string, string> = {};
    if (paid !== null && (Number.isNaN(paid) || paid > MAX_RUPEES * 100))
      found.price = AMOUNT_ERROR;
    if (bought && !isPastOrToday(bought))
      found.purchased_on = "Write a day up to today, as year-month-day.";
    setErrors(found);
    setProblem(null);
    if (Object.keys(found).length > 0) return;
    try {
      const made = await purchase.mutateAsync({
        price: paid,
        purchased_on: bought || null,
        size_label: size.trim() || null,
      });
      toast.success(`${candidate.display_name} added to your wardrobe`);
      if (stillOpen()) {
        onClose();
        onBought(made.item_id);
      }
    } catch (error) {
      const { fields, message } = problemFrom(error);
      if (!stillOpen()) toast.error(message);
      else {
        setErrors(fields);
        setProblem(message);
      }
    }
  }

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      onRequestClose={onClose}
    >
      <SheetContent
        title="Add it to your wardrobe"
        actions={
          <>
            <Button
              label="Add to wardrobe"
              loading={purchase.isPending}
              onPress={() => void confirm()}
            />
            <Button label="Cancel" variant="secondary" onPress={onClose} />
          </>
        }
      >
        <AppText color="ink-soft">
          It becomes an item, with its photo, and suggestions start using it.
        </AppText>
        {problem && <Alert tone="error">{problem}</Alert>}
        <TextField
          label="Price paid, in rupees (optional)"
          error={errors.price}
          value={price}
          onChangeText={setPrice}
          keyboardType="decimal-pad"
          autoComplete="off"
        />
        <TextField
          label="Bought on (optional)"
          hint={`Year-month-day, like ${todayIso()}.`}
          error={errors.purchased_on}
          value={day}
          onChangeText={setDay}
          keyboardType="numbers-and-punctuation"
          maxLength={10}
          autoComplete="off"
        />
        <TextField
          label="Size (optional)"
          error={errors.size_label}
          value={size}
          onChangeText={setSize}
          maxLength={20}
          autoComplete="off"
        />
      </SheetContent>
    </Modal>
  );
}
