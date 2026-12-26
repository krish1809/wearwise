import { useState } from "react";
import { Modal, Platform } from "react-native";

import { type ApiProblem, problemFrom } from "../api/errors";
import {
  Alert,
  AppText,
  Button,
  Select,
  SheetContent,
  toast,
} from "../components";
import { useStillOpen } from "../lib/useStillOpen";
import {
  type Profile,
  type Reference,
  useSaveProfile,
} from "../profile/profile";
import { WEEKDAYS } from "./week";

type Props = { profile: Profile; reference: Reference; onClose: () => void };

/** The usual occasion for each weekday, and the laundry day. Mounted only while it's open. */
export function UsualWeekSheet({ profile, reference, onClose }: Props) {
  const [days, setDays] = useState<Record<string, string>>(
    profile.weekday_occasions,
  );
  const [laundry, setLaundry] = useState(
    profile.laundry_weekday === null ? "" : String(profile.laundry_weekday),
  );
  const [problem, setProblem] = useState<ApiProblem | null>(null);
  const saveProfile = useSaveProfile();
  const stillOpen = useStillOpen();

  async function save() {
    setProblem(null);
    try {
      await saveProfile.mutateAsync({
        weekday_occasions: Object.fromEntries(
          Object.entries(days).filter(([, occasion]) => occasion),
        ),
        laundry_weekday: laundry === "" ? null : Number(laundry),
      });
    } catch (error) {
      if (!stillOpen()) toast.error("Couldn't save your usual week.");
      setProblem(problemFrom(error));
      return;
    }
    if (stillOpen()) onClose();
    toast.success("Usual week saved");
  }

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      onRequestClose={onClose}
    >
      <SheetContent
        title="Your usual week"
        actions={
          <>
            {problem && <Alert tone="error">{problem.message}</Alert>}
            <Button
              label="Save"
              accessibilityLabel="Save your usual week"
              loading={saveProfile.isPending}
              onPress={() => void save()}
            />
            <Button label="Cancel" variant="secondary" onPress={onClose} />
          </>
        }
      >
        <AppText color="ink-soft">
          What each day is usually for. An event on a day takes its place.
        </AppText>
        {WEEKDAYS.map((name, index) => (
          <Select
            key={name}
            label={name}
            value={days[String(index)] ?? ""}
            options={[
              { value: "", label: "Nothing usual" },
              ...reference.occasions.map((o) => ({
                value: o.id,
                label: o.name,
              })),
            ]}
            onChange={(value) => setDays({ ...days, [String(index)]: value })}
          />
        ))}
        <Select
          label="Laundry day"
          value={laundry}
          options={[
            { value: "", label: "No fixed day" },
            ...WEEKDAYS.map((name, index) => ({
              value: String(index),
              label: name,
            })),
          ]}
          error={problem?.fields.laundry_weekday}
          onChange={setLaundry}
        />
        <AppText variant="small" color="ink-soft">
          From this day, the plan counts everything clean again.
        </AppText>
      </SheetContent>
    </Modal>
  );
}
