import { useState } from "react";
import { Modal, Platform, View } from "react-native";

import { problemFrom } from "../api/errors";
import {
  Alert,
  AppText,
  Button,
  OutfitBoard,
  SheetContent,
  Skeleton,
  type SlotInfo,
  SwatchStrip,
  toast,
} from "../components";
import { dayPhrase } from "../lib/dates";
import { piecesName } from "../lib/text";
import { useStillOpen } from "../lib/useStillOpen";
import { useBoardPieces } from "../outfits/board";
import { ReasonList } from "../outfits/ReasonList";
import { useTheme } from "../theme";
import { useDayOptions } from "./week";

type Option = NonNullable<ReturnType<typeof useDayOptions>["data"]>[number];

type Props = {
  day: string;
  start: string;
  slots: SlotInfo[];
  familyHex: Map<string, string | null>;
  onClose: () => void;
  /** Puts the outfit on the day; answers what went wrong, or null. */
  onChoose: (itemIds: string[]) => Promise<string | null>;
};

/** Other outfits for a day. Mounted only while it's open. */
export function SwapSheet({
  day,
  start,
  slots,
  familyHex,
  onClose,
  onChoose,
}: Props) {
  const { space } = useTheme();
  const options = useDayOptions(start, day);
  const stillOpen = useStillOpen();
  const [choosing, setChoosing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(option: Option) {
    setError(null);
    setChoosing(option.item_ids.join());
    const problem = await onChoose(option.item_ids);
    setChoosing(null);
    if (problem) {
      if (!stillOpen()) toast.error(problem);
      setError(problem);
      return;
    }
    if (stillOpen()) onClose();
    toast.success("Swapped. The day is locked, so planning again keeps it.");
  }

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      onRequestClose={onClose}
    >
      <SheetContent
        title={`Other outfits for ${dayPhrase(day).replace(/^on /, "")}`}
        actions={
          <>
            {error && <Alert tone="error">{error}</Alert>}
            <Button label="Close" variant="secondary" onPress={onClose} />
          </>
        }
      >
        <AppText color="ink-soft">
          Each keeps the rest of the week within the rules: nothing past its
          wash, no top twice in three days.
        </AppText>
        {options.isError ? (
          <Alert tone="error">{problemFrom(options.error).message}</Alert>
        ) : !options.data ? (
          <View
            accessible
            accessibilityLabel="Finding outfits"
            style={{ gap: space[3] }}
          >
            <Skeleton height={220} rounded="card" />
            <Skeleton height={220} rounded="card" />
          </View>
        ) : options.data.length === 0 ? (
          <Alert>
            Nothing else fits this day without breaking the rest of the week.
          </Alert>
        ) : (
          <View style={{ gap: space[5] }}>
            {options.data.map((option) => (
              <OptionCard
                key={option.item_ids.join()}
                option={option}
                slots={slots}
                familyHex={familyHex}
                loading={choosing === option.item_ids.join()}
                disabled={choosing !== null}
                onPress={() => void choose(option)}
              />
            ))}
          </View>
        )}
      </SheetContent>
    </Modal>
  );
}

function OptionCard({
  option,
  slots,
  familyHex,
  loading,
  disabled,
  onPress,
}: {
  option: Option;
  slots: SlotInfo[];
  familyHex: Map<string, string | null>;
  loading: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const { space } = useTheme();
  const pieces = useBoardPieces(option.pieces);
  const name = piecesName(option.pieces);
  return (
    <View style={{ gap: space[2] }}>
      <OutfitBoard
        pieces={pieces}
        slots={slots}
        familyHex={familyHex}
        size="small"
        settle
      />
      <SwatchStrip pieces={pieces} familyHex={familyHex} />
      <AppText variant="label">{name}</AppText>
      <ReasonList reasons={option.reasons} />
      <View style={{ alignSelf: "flex-start" }}>
        <Button
          label="Choose this"
          accessibilityLabel={`Wear ${name}`}
          loading={loading}
          disabled={disabled}
          onPress={onPress}
        />
      </View>
    </View>
  );
}
