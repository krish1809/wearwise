import { StyleSheet, Text, View } from "react-native";

// The first screen while the app is being built: signing in arrives in M15's fourth slice.
export default function Start() {
  return (
    <View style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>
        WearWise
      </Text>
      <Text style={styles.line}>Your wardrobe, on your phone.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8 },
  title: { fontSize: 32, fontWeight: "600" },
  line: { fontSize: 16 },
});
