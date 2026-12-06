import { Link } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, StyleSheet } from "react-native";
import { useColors } from "@/theme";

export function SettingsButton() {
  const c = useColors();
  return (
    <Link href="/settings" asChild>
      <Pressable accessibilityRole="button" aria-label="Settings" style={styles.button}>
        <SymbolView name={{ ios: "gearshape", android: "settings", web: "settings" }} tintColor={c.text} size={24} />
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  button: { width: 48, height: 48, alignItems: "center", justifyContent: "center", marginRight: 4 },
});
