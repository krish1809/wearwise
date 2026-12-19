import { type ReactNode, useState } from "react";
import { View } from "react-native";

import { type ApiProblem, problemFrom } from "../../api/errors";
import { Alert } from "../../components";
import { useTheme } from "../../theme";
import {
  type Profile,
  type ProfileChanges,
  type Reference,
  useSaveProfile,
} from "../profile";

/**
 * What every profile section form takes. The same forms appear in onboarding (with Back,
 * Skip, and Continue) and, from slice 7, in Settings (with Save and Clear); only the buttons
 * differ. As on the website.
 */
export type SectionFormProps = {
  profile: Profile;
  reference: Reference;
  /** Sent with every save, such as how far onboarding got. */
  alsoSave?: ProfileChanges;
  onSaved?: (profile: Profile) => void;
  /** The buttons under the form; `save` checks and sends the form. */
  actions: (state: { saving: boolean; save: () => void }) => ReactNode;
};

/** Saving a section: the API's messages, and whether a save is running. */
export function useSectionSave({
  alsoSave,
  onSaved,
}: Pick<SectionFormProps, "alsoSave" | "onSaved">) {
  const save = useSaveProfile();
  const [problem, setProblem] = useState<ApiProblem | null>(null);

  async function submit(changes: ProfileChanges) {
    // A second press while saving does nothing.
    if (save.isPending) return;
    setProblem(null);
    try {
      const profile = await save.mutateAsync({ ...changes, ...alsoSave });
      onSaved?.(profile);
    } catch (error) {
      setProblem(problemFrom(error));
    }
  }

  return {
    submit,
    saving: save.isPending,
    problem,
    /** The API's message for one field, if it sent one. */
    apiError: (field: string): string | undefined => problem?.fields[field],
  };
}

type FrameProps = {
  problem: ApiProblem | null;
  /** True when the form found mistakes before sending anything. */
  hasErrors?: boolean;
  actions: ReactNode;
  children: ReactNode;
};

export function SectionFormFrame({
  problem,
  hasErrors = false,
  actions,
  children,
}: FrameProps) {
  const { space } = useTheme();
  return (
    <View style={{ gap: space[5] }}>
      {problem && <Alert tone="error">{problem.message}</Alert>}
      {hasErrors && !problem && (
        <Alert tone="error">Check the highlighted fields.</Alert>
      )}
      {children}
      {actions}
    </View>
  );
}
