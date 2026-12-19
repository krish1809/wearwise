import { useState } from "react";
import { View } from "react-native";

import { Alert, AppText, Button } from "../components";
import { useTheme } from "../theme";
import { useAuth } from "./AuthProvider";

const SECTIONS = [
  { id: "menswear", name: "A menswear wardrobe" },
  { id: "womenswear", name: "A womenswear wardrobe" },
] as const;

type Section = (typeof SECTIONS)[number]["id"];

/**
 * A fresh sample wardrobe of the visitor's own, signed in at once, with no sign-up; deleted a
 * day later. The website offers the same two in a menu; a phone shows both as buttons.
 */
export function DemoChoices() {
  const { space } = useTheme();
  const { startDemo } = useAuth();
  const [starting, setStarting] = useState<Section | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function start(section: Section) {
    setStarting(section);
    setProblem(null);
    const result = await startDemo(section);
    // Signed in: the app moves to the signed-in screens and this one goes away.
    if (!result.ok) {
      setProblem(result.problem.message);
      setStarting(null);
    }
  }

  return (
    <View style={{ gap: space[2] }}>
      <AppText variant="label" accessibilityRole="header">
        Try the demo
      </AppText>
      <AppText variant="small" color="ink-soft">
        A sample wardrobe of everyday staples, yours for a day. No sign-up.
      </AppText>
      {problem && <Alert tone="error">{problem}</Alert>}
      {SECTIONS.map((section) => (
        <Button
          key={section.id}
          label={section.name}
          variant="secondary"
          loading={starting === section.id}
          disabled={starting !== null && starting !== section.id}
          onPress={() => void start(section.id)}
        />
      ))}
    </View>
  );
}
