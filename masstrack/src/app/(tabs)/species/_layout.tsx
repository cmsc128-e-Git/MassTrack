import { Stack, useRouter } from "expo-router";
import { Pressable, StyleSheet, Text } from "react-native";
import { SettingsButton } from "@/components/SettingsButton";
import { useColors } from "@/theme";

export const unstable_settings = { initialRouteName: "index" };

export default function SpeciesLayout() {
  const router = useRouter();
  const c = useColors();

  return (
    <Stack screenOptions={{ headerShown: true, headerShadowVisible: false, headerTitleAlign: "left" }}>
      <Stack.Screen name="index" options={{ title: "Species library", headerRight: SettingsButton }} />
      <Stack.Screen name="[name]" options={{
        title: "Species detail",
        headerTitle: "",
        headerBackVisible: false,
        headerLeft: () => (
          <Pressable accessibilityRole="button" accessibilityLabel="Back to species library"
            onPress={() => router.dismissTo("/species")} style={styles.back}>
            <Text style={[styles.chevron, { color: c.text }]}>‹</Text>
            <Text style={[styles.backLabel, { color: c.text }]}>Back</Text>
          </Pressable>
        ),
      }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  back: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12, paddingRight: 12 },
  chevron: { fontSize: 28 },
  backLabel: { fontSize: 16, fontWeight: "600" },
});
