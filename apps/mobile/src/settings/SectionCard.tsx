import { useState } from "react";
import { View } from "react-native";

import { problemFrom } from "../api/errors";
import { AppText, Button, Card, toast } from "../components";
import {
  clearing,
  type Profile,
  type ProfileChanges,
  type Reference,
  useSaveProfile,
} from "../profile/profile";
import type { ProfileSection } from "../profile/sections";
import { useTheme } from "../theme";

/** One profile section with Save, and Clear answers with an Undo, as on the website. */
export function SectionCard({
  section,
  profile,
  reference,
}: {
  section: ProfileSection;
  profile: Profile;
  reference: Reference;
}) {
  const { space } = useTheme();
  // Changing the key redraws the form from the saved profile, after Clear or Undo.
  const [version, setVersion] = useState(0);
  const save = useSaveProfile();

  async function replace(changes: ProfileChanges, done: () => void) {
    if (save.isPending) return;
    try {
      await save.mutateAsync(changes);
      setVersion((current) => current + 1);
      done();
    } catch (error) {
      toast.error(problemFrom(error).message);
    }
  }

  function clear() {
    const before = Object.fromEntries(
      section.fields.map((field) => [field, profile[field as keyof Profile]]),
    ) as ProfileChanges;
    void replace(clearing(section.fields), () =>
      toast.success(`${section.title} cleared`, {
        action: {
          label: "Undo",
          onClick: () =>
            void replace(before, () =>
              toast.success(`${section.title} restored`),
            ),
        },
      }),
    );
  }

  return (
    <Card style={{ gap: space[3] }}>
      <View style={{ gap: space[0] }}>
        <AppText variant="title" accessibilityRole="header">
          {section.title}
        </AppText>
        <AppText color="ink-soft">{section.intro}</AppText>
      </View>
      <section.Form
        key={version}
        profile={profile}
        reference={reference}
        onSaved={() => toast.success(`${section.title} saved`)}
        actions={({ saving, save: submit }) => (
          <View
            style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}
          >
            <Button
              label="Save"
              loading={saving}
              disabled={save.isPending}
              onPress={submit}
              accessibilityLabel={`Save ${section.title.toLowerCase()}`}
            />
            <Button
              label="Clear answers"
              variant="quiet"
              loading={save.isPending && !saving}
              disabled={saving}
              onPress={clear}
              accessibilityLabel={`Clear ${section.title.toLowerCase()}`}
            />
          </View>
        )}
      />
    </Card>
  );
}
