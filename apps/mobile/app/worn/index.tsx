import { useRouter } from "expo-router";
import Plus from "lucide-react-native/icons/plus";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText, BackLink, Button, EmptyState } from "../../src/components";
import { ReferenceData } from "../../src/outfits/ReferenceData";
import { useTheme } from "../../src/theme";
import { WearLogList } from "../../src/worn/WearLogList";

/** What was worn, day by day, as on the website. */
export default function WearLogPage() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, space } = useTheme();
  return (
    <ReferenceData>
      {(reference) => (
        // The scroll area starts below the status bar, so nothing passes behind the clock.
        <View style={{ flex: 1, paddingTop: insets.top }}>
          <ScrollView
            contentContainerStyle={{
              padding: space[4],
              paddingTop: space[2],
              paddingBottom: insets.bottom + space[5],
              gap: space[4],
              width: "100%",
              maxWidth: 720,
              alignSelf: "center",
            }}
          >
            <BackLink
              label="Back"
              accessibilityLabel="Back"
              onPress={() =>
                router.canGoBack() ? router.back() : router.replace("/outfits")
              }
            />
            <View style={{ gap: space[0] }}>
              <AppText variant="heading" accessibilityRole="header">
                Wear log
              </AppText>
              <AppText color="ink-soft">
                What you wore, day by day. Every wear count comes from here.
              </AppText>
            </View>
            <Button
              label="Log what you wore"
              icon={<Plus size={20} color={colors["on-ink"]} />}
              onPress={() => router.push("/worn/new")}
            />
            <WearLogList
              reference={reference}
              empty={
                <EmptyState
                  title="Nothing logged yet"
                  message="Mark an outfit as worn from its page, or log loose items."
                  action={
                    <Button
                      label="Choose an outfit"
                      variant="secondary"
                      onPress={() => router.dismissTo("/outfits")}
                    />
                  }
                />
              }
            />
          </ScrollView>
        </View>
      )}
    </ReferenceData>
  );
}
