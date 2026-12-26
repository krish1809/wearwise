import { useRouter } from "expo-router";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { problemFrom } from "../src/api/errors";
import { useAuth } from "../src/auth/AuthProvider";
import { Alert, AppText, Button, ErrorState } from "../src/components";
import { isSavedCopy } from "../src/offline/saved";
import {
  ONBOARDING_STEPS,
  type Profile,
  type Reference,
  useFinishOnboarding,
  useProfile,
  useReference,
  useSaveProfile,
} from "../src/profile/profile";
import { PROFILE_SECTIONS } from "../src/profile/sections";
import { Screen, Waiting } from "../src/startup/StartGate";
import { useTheme } from "../src/theme";

type Action = "continue" | "skip" | "all";

/**
 * Six short steps, each optional, as on the website. Continue saves the step; Skip moves on
 * without saving; Skip all ends onboarding at once. The step reached is saved, so closing the
 * app loses nothing.
 */
export default function Onboarding() {
  const profile = useProfile();
  const reference = useReference();

  if (profile.isError || reference.isError) {
    return (
      <Screen>
        <ErrorState
          title="Couldn't reach WearWise"
          message="Check your connection and try again."
          action={
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => {
                void profile.refetch();
                void reference.refetch();
              }}
            />
          }
        />
      </Screen>
    );
  }
  if (!profile.data || isSavedCopy(profile) || !reference.data)
    return <Waiting />;
  return <Steps profile={profile.data} reference={reference.data} />;
}

function Steps({
  profile,
  reference,
}: {
  profile: Profile;
  reference: Reference;
}) {
  const { colors, space } = useTheme();
  const insets = useSafeAreaInsets();
  const { finishedOnboarding } = useAuth();
  const router = useRouter();
  const saveProfile = useSaveProfile();
  const finish = useFinishOnboarding();
  // Start where the person left off; someone who finished before starts again at the top.
  const [step, setStep] = useState(() =>
    profile.onboarding_step >= ONBOARDING_STEPS ? 0 : profile.onboarding_step,
  );
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const firstStep = useRef(true);

  const section = PROFILE_SECTIONS[step];
  const isLast = step === ONBOARDING_STEPS - 1;

  // Each new step is a new screen: back to the top, and a screen reader hears where it is.
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    scroll.current?.scrollTo({ y: 0, animated: false });
    AccessibilityInfo.announceForAccessibility(
      `Step ${step + 1} of ${ONBOARDING_STEPS}: ${section.title}`,
    );
  }, [step, section.title]);

  /** Run one of the buttons' actions; on success the flow moves on, so `action` stays set. */
  async function run(kind: Action, work: () => Promise<void>) {
    if (action !== null) return;
    setError(null);
    setAction(kind);
    try {
      await work();
    } catch (failure) {
      setError(problemFrom(failure).message);
      setAction(null);
    }
  }

  /** Onboarding is over: on to Home (back to it, for someone who came from "Finish setup"). */
  function done() {
    finishedOnboarding();
    router.replace("/");
  }

  async function advance(from: number) {
    if (from === ONBOARDING_STEPS - 1) {
      await finish.mutateAsync(false);
      done();
      return;
    }
    setStep(from + 1);
    setAction(null);
  }

  const skipAll = () =>
    run("all", async () => {
      await finish.mutateAsync(true);
      done();
    });

  // Only the step reached is saved; the answers on this screen stay as they were.
  const skipStep = (from: number) =>
    run("skip", async () => {
      await saveProfile.mutateAsync({ onboarding_step: from + 1 });
      await advance(from);
    });

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: space[4],
          paddingTop: insets.top + space[3],
          paddingBottom: insets.bottom + space[5],
          gap: space[4],
          width: "100%",
          maxWidth: 560,
          alignSelf: "center",
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            minHeight: 44,
          }}
        >
          <AppText variant="smallLabel" color="ink-soft">
            Step {step + 1} of {ONBOARDING_STEPS}
          </AppText>
          {step === 0 && (
            <Button
              label="Skip all"
              variant="quiet"
              loading={action === "all"}
              disabled={action !== null}
              onPress={() => void skipAll()}
            />
          )}
        </View>
        {/* Progress, for the eye; the step line above says the same in words. */}
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ flexDirection: "row", gap: 6 }}
        >
          {Array.from({ length: ONBOARDING_STEPS }, (_, index) => (
            <View
              key={index}
              style={{
                flex: 1,
                height: 6,
                borderRadius: 3,
                backgroundColor: index <= step ? colors.denim : colors.line,
              }}
            />
          ))}
        </View>
        <View style={{ gap: space[1] }}>
          <AppText variant="heading" accessibilityRole="header">
            {section.title}
          </AppText>
          <AppText color="ink-soft">{section.intro}</AppText>
        </View>
        {error && <Alert tone="error">{error}</Alert>}
        <section.Form
          key={section.id}
          profile={profile}
          reference={reference}
          alsoSave={{ onboarding_step: step + 1 }}
          onSaved={() => void run("continue", () => advance(step))}
          actions={({ saving, save }) => (
            <View style={{ gap: space[2] }}>
              <Button
                label={isLast ? "Finish" : "Continue"}
                loading={saving || action === "continue"}
                disabled={action !== null}
                onPress={save}
              />
              <Button
                label="Skip this step"
                variant="secondary"
                loading={action === "skip"}
                disabled={action !== null || saving}
                onPress={() => void skipStep(step)}
              />
              {step > 0 && (
                <Button
                  label="Back"
                  variant="quiet"
                  disabled={action !== null || saving}
                  onPress={() => setStep(step - 1)}
                />
              )}
            </View>
          )}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
