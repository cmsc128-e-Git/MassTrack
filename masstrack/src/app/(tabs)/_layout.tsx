import { Link, usePathname } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { GlassView } from "expo-glass-effect";
import { SymbolView, type AndroidSymbol, type SFSymbol, type SymbolViewProps } from "expo-symbols";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SettingsButton } from "@/components/SettingsButton";
import { useColors, useScheme } from "@/theme";

// iOS uses SF Symbols; Android and web use Material Symbols.
const icon = (ios: SFSymbol, android: AndroidSymbol): SymbolViewProps["name"] => ({ ios, android, web: android });

const tabs = [
  { name: "index", title: "Projects", icon: icon("folder", "folder") },
  { name: "input", title: "Input", icon: icon("square.and.pencil", "edit_note") },
  { name: "sheet", title: "Sheet", icon: icon("tablecells", "table") },
  { name: "species", title: "Species", icon: icon("leaf", "eco") },
  { name: "dictionary", title: "Formulas", icon: icon("function", "functions") },
];

// Sheet header: Insights opens Group insights (Figma "Data sheet" frame). Shown on the Sheet list only,
// since the Sheet stack's other screens (Edit tree, Group insights) share this header.
function SheetActions() {
  const c = useColors();
  const onList = usePathname() === "/sheet";

  return (
    <View style={styles.headerActions}>
      {onList && (
        <Link href="/sheet/insights" asChild>
          <Pressable style={StyleSheet.flatten([styles.insightsButton, { borderColor: c.accent }])}>
            <SymbolView name={icon("chart.bar.fill", "bar_chart")} tintColor={c.text} size={18} />
            <Text style={[styles.insightsLabel, { color: c.text }]}>Insights</Text>
          </Pressable>
        </Link>
      )}
      <SettingsButton />
    </View>
  );
}

export default function TabLayout() {
  const c = useColors();
  const dark = useScheme() === "dark";
  const { bottom, left, right } = useSafeAreaInsets();
  // Figma BottomNav: a 64pt pill 8pt below the bar's top, with the 56pt tabs inset 4pt inside it.
  // The pill sits above the home indicator / gesture area, with at least 8pt under it.
  const below = Math.max(bottom, 8);

  return (
    <Tabs
      screenOptions={{
        headerTitleAlign: "left",
        headerShadowVisible: false,
        headerTitleStyle: styles.title,
        tabBarInactiveTintColor: c.inactive,
        tabBarBackground: () => (
          <View
            pointerEvents="none"
            style={[
              styles.glassPill,
              {
                left: left + 12,
                right: right + 12,
                bottom: below,
                borderColor: c.border,
                backgroundColor: dark ? "rgba(30,30,30,0.84)" : "rgba(255,255,255,0.84)",
              },
            ]}
          >
            <GlassView
              colorScheme={dark ? "dark" : "light"}
              glassEffectStyle="regular"
              tintColor={c.surface}
              style={StyleSheet.absoluteFill}
            />
          </View>
        ),
        tabBarStyle: {
          height: 8 + 64 + below,
          paddingTop: 12,
          paddingBottom: below + 4,
          // 12pt to the pill, then 6pt (3pt padding + 3pt margin) to the first tab, as in Figma.
          paddingHorizontal: Math.max(left, right) + 15,
          // Same colour as the screens, so the strip around the pill doesn't show as a separate band.
          backgroundColor: c.bg,
          borderTopWidth: 0,
          elevation: 0,
        },
        // Every selected tab gets the same tinted pill behind its icon and label (Figma "Sheet" tab).
        tabBarActiveBackgroundColor: `${c.accent}26`,
        tabBarItemStyle: styles.tab,
        tabBarIconStyle: styles.pill,
      }}
    >
      {tabs.map(({ name, title, icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            headerTitle: name === "input" ? "New analysis" : title,
            headerRight: () => (name === "sheet" ? <SheetActions /> : <SettingsButton />),
            tabBarIcon: ({ focused, color }) => (
              <View style={styles.pill}>
                <SymbolView
                  name={icon}
                  tintColor={focused ? c.accent : color}
                  size={22}
                />
              </View>
            ),
            tabBarLabel: ({ focused, color, children }) => (
              <View style={styles.labelWrap}>
                <Text
                  style={[
                    styles.label,
                    {
                      color: focused ? c.accent : color,
                      fontWeight: focused ? "600" : "400",
                      // Underline marks the current tab without relying on colour alone.
                      textDecorationLine: focused ? "underline" : "none",
                    },
                  ]}
                >
                  {children}
                </Text>
              </View>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 20, fontWeight: "600" },
  pill: { width: 52, height: 28, alignItems: "center", justifyContent: "center" },
  labelWrap: { minWidth: 52, minHeight: 20, alignItems: "center", gap: 3 },
  label: { fontSize: 12 },
  glassPill: { position: "absolute", top: 8, borderWidth: 1, borderRadius: 36, overflow: "hidden" },
  tab: { marginHorizontal: 3, borderRadius: 28, overflow: "hidden" },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 4 },
  insightsButton: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 12, borderWidth: 1.5, borderRadius: 12 },
  insightsLabel: { fontSize: 14, fontWeight: "600" },
});
