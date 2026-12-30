import { useRouter } from "expo-router";
import { View } from "react-native";

import { AuthScreen } from "../src/auth/AuthScreen";
import { DemoChoices } from "../src/auth/DemoChoices";
import { PrivacyLink } from "../src/auth/PrivacyLink";
import { AppText, Button } from "../src/components";
import { useTheme } from "../src/theme";

/** The first screen for someone signed out: the website's landing page, made for a phone. */
export default function Welcome() {
  const { space } = useTheme();
  const router = useRouter();
  return (
    <AuthScreen title="Know what to wear.">
      <AppText color="ink-soft">
        WearWise is a wardrobe app for the clothes you already own. It shows you
        the outfits you can make, says why they work, and tells you what a new
        purchase would add before you spend.
      </AppText>
      <Button
        label="Create an account"
        onPress={() => router.push("/register")}
      />
      <Button
        label="Log in"
        variant="secondary"
        onPress={() => router.push("/login")}
      />
      <View style={{ marginTop: space[3] }}>
        <DemoChoices />
      </View>
      <PrivacyLink label="Privacy" variant="quiet" />
      {/* The style guide is for checking the design; release builds don't have it. */}
      {__DEV__ && (
        <View style={{ marginTop: space[4] }}>
          <Button
            label="Open the style guide"
            variant="quiet"
            onPress={() => router.push("/styleguide")}
          />
        </View>
      )}
    </AuthScreen>
  );
}
