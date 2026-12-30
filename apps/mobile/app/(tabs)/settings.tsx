import { useRouter } from "expo-router";
import BookOpen from "lucide-react-native/icons/book-open";
import ChartColumn from "lucide-react-native/icons/chart-column";
import ShoppingBag from "lucide-react-native/icons/shopping-bag";
import Sparkles from "lucide-react-native/icons/sparkles";
import TrendingUp from "lucide-react-native/icons/trending-up";
import { type ComponentRef, useRef, useState } from "react";
import { KeyboardAvoidingView, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { type User, useAuth } from "../../src/auth/AuthProvider";
import { LogOutButton } from "../../src/auth/LogOutButton";
import {
  AppText,
  Button,
  Card,
  ErrorState,
  RadioGroup,
  Skeleton,
} from "../../src/components";
import { PrivacyLink } from "../../src/auth/PrivacyLink";
import { SectionTabs } from "../../src/components/SectionTabs";
import { isSavedCopy } from "../../src/offline/saved";
import { useProfile, useReference } from "../../src/profile/profile";
import { PROFILE_SECTIONS } from "../../src/profile/sections";
import { BrandNotes } from "../../src/settings/BrandNotes";
import { NameForm } from "../../src/settings/NameForm";
import { DeleteAccount } from "../../src/settings/DeleteAccount";
import { ProfilePhoto } from "../../src/settings/ProfilePhoto";
import { Reminders } from "../../src/settings/Reminders";
import { SectionCard } from "../../src/settings/SectionCard";
import { SignedInDevices } from "../../src/settings/SignedInDevices";
import { SignInMethods } from "../../src/settings/SignInMethods";
import { WeeklyEmail } from "../../src/settings/WeeklyEmail";
import {
  type ThemePreference,
  useTheme,
  useThemePreference,
} from "../../src/theme";
import { useAIStatus } from "../../src/wardrobe/photos";

// The website's settings tabs, and which profile sections each one shows.
const TABS = [
  {
    value: "profile",
    label: "Profile",
    sections: ["about", "sizes", "measurements"],
  },
  { value: "style", label: "Style", sections: ["occasions", "style"] },
  { value: "budget", label: "Budget", sections: ["budget"] },
  { value: "brands", label: "Brands", sections: [] },
  { value: "account", label: "Account", sections: [] },
] as const;
type Tab = (typeof TABS)[number]["value"];

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: "system", label: "Like this device" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

/** The More tab: the ways to the pages without a tab of their own, then Settings, as the website's: the profile sections and photo, brand notes, and the account. */
export default function SettingsScreen() {
  const { colors, space } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { state } = useAuth();
  // The stylist shows only where it's switched on (it's off until a key is set).
  const aiStatus = useAIStatus();
  const [tab, setTab] = useState<Tab>("profile");
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  if (state.status !== "signed-in") return null;
  const current = TABS.find((t) => t.value === tab)!;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: space[4],
          paddingTop: insets.top + space[3],
          paddingBottom: space[5],
          gap: space[4],
          width: "100%",
          maxWidth: 720,
          alignSelf: "center",
        }}
      >
        <Button
          label="Shopping"
          variant="secondary"
          icon={<ShoppingBag size={20} color={colors.ink} />}
          onPress={() => router.push("/shopping")}
        />
        <Button
          label="Weekly picks"
          variant="secondary"
          icon={<TrendingUp size={20} color={colors.ink} />}
          onPress={() => router.push("/picks")}
        />
        <Button
          label="Insights"
          variant="secondary"
          icon={<ChartColumn size={20} color={colors.ink} />}
          onPress={() => router.push("/insights")}
        />
        <Button
          label="Style Guide"
          variant="secondary"
          icon={<BookOpen size={20} color={colors.ink} />}
          onPress={() => router.push("/guide")}
        />
        {aiStatus.data?.available && (
          <Button
            label="Stylist"
            variant="secondary"
            icon={<Sparkles size={20} color={colors.ink} />}
            onPress={() => router.push("/stylist")}
          />
        )}
        <AppText variant="heading" accessibilityRole="header">
          Settings
        </AppText>
        {/* Above the sections, so it shows whichever one is open. */}
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: space[2],
          }}
        >
          <AppText variant="small" color="ink-soft" style={{ flexShrink: 1 }}>
            {state.user.is_demo
              ? "You're using the demo. Logging out closes it for good."
              : `Logged in as ${state.user.email}`}
          </AppText>
          <LogOutButton label="Log out" />
        </View>
        <SectionTabs
          label="Settings sections"
          tabs={TABS}
          value={tab}
          onChange={(value) => {
            setTab(value);
            scroll.current?.scrollTo({ y: 0, animated: false });
          }}
        />

        {tab === "brands" ? (
          <View style={{ gap: space[3] }}>
            <AppText color="ink-soft">
              Sizes differ between brands. Keep a note of what fits you at each
              one, and how its quality and prices compare.
            </AppText>
            <BrandNotes />
          </View>
        ) : tab === "account" ? (
          <AccountTab user={state.user} />
        ) : (
          <View style={{ gap: space[4] }}>
            {tab === "profile" && <ProfilePhoto user={state.user} />}
            <ProfileTab sectionIds={current.sections} />
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function ProfileTab({ sectionIds }: { sectionIds: readonly string[] }) {
  const { space } = useTheme();
  const profile = useProfile();
  const reference = useReference();

  if (
    (profile.isError && (!profile.data || isSavedCopy(profile))) ||
    (reference.isError && !reference.data)
  ) {
    return (
      <ErrorState
        title="Couldn't load your profile"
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
    );
  }
  if (!profile.data || isSavedCopy(profile) || !reference.data) {
    return (
      <View style={{ gap: space[3] }} accessibilityLabel="Loading">
        <Skeleton height={192} rounded="card" />
        <Skeleton height={192} rounded="card" />
      </View>
    );
  }
  return (
    <View style={{ gap: space[4] }}>
      {PROFILE_SECTIONS.filter((section) =>
        sectionIds.includes(section.id),
      ).map((section) => (
        <SectionCard
          key={section.id}
          section={section}
          profile={profile.data}
          reference={reference.data}
        />
      ))}
    </View>
  );
}

function AccountTab({ user }: { user: User }) {
  const { space } = useTheme();
  const [theme, setTheme] = useThemePreference();

  return (
    <View style={{ gap: space[4] }}>
      <Card style={{ gap: space[3] }}>
        <AppText variant="title" accessibilityRole="header">
          Account
        </AppText>
        <NameForm user={user} />
        <View style={{ gap: space[0] }}>
          <AppText variant="smallLabel">Email</AppText>
          <AppText>{user.email}</AppText>
        </View>
      </Card>

      <Reminders />
      <WeeklyEmail isDemo={user.is_demo} />
      {!user.is_demo && <SignInMethods />}
      <SignedInDevices />

      <Card style={{ gap: space[3] }}>
        <AppText variant="title" accessibilityRole="header">
          Theme
        </AppText>
        <RadioGroup
          label="Theme"
          options={THEMES}
          value={theme}
          onChange={(value) => setTheme(value as ThemePreference)}
        />
      </Card>

      <Card style={{ gap: space[3] }}>
        <AppText variant="title" accessibilityRole="header">
          Your data
        </AppText>
        <AppText color="ink-soft">
          To download everything stored for your account, open Settings on the
          website.
        </AppText>
        <PrivacyLink
          label="What's stored, and who sees it"
          variant="secondary"
        />
      </Card>

      <DeleteAccount email={user.email} />
    </View>
  );
}
