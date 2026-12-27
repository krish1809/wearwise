import { Tabs } from "expo-router";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import Ellipsis from "lucide-react-native/icons/ellipsis";
import House from "lucide-react-native/icons/house";
import Layers from "lucide-react-native/icons/layers";
import Shirt from "lucide-react-native/icons/shirt";

import { useReminders } from "../../src/reminders/useReminders";
import { useOpenWaiting } from "../../src/share/opening";
import { useTheme } from "../../src/theme";

/**
 * The signed-in app's tabs, as the website's phone tab bar. More holds Shopping, the
 * weekly picks, Insights, the Style Guide, the stylist, and the settings.
 */
export default function TabsLayout() {
  const { colors, fonts } = useTheme();
  useReminders();
  useOpenWaiting();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.denim,
        tabBarInactiveTintColor: colors["ink-soft"],
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.line,
        },
        tabBarLabelStyle: { fontFamily: fonts.textMedium, fontSize: 12 },
        sceneStyle: { backgroundColor: colors.paper },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color, size }) => <House color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="wardrobe"
        options={{
          title: "Wardrobe",
          tabBarIcon: ({ color, size }) => <Shirt color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="outfits"
        options={{
          title: "Outfits",
          tabBarIcon: ({ color, size }) => <Layers color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="week"
        options={{
          title: "My Week",
          tabBarIcon: ({ color, size }) => (
            <CalendarDays color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "More",
          tabBarIcon: ({ color, size }) => (
            <Ellipsis color={color} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
