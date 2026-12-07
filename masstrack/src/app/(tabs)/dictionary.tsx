
import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useColors } from "@/theme";
import { find_formula, get_formula } from "@/dependencies/formulas/registry";

const icon = (ios: string, android: string) =>
  ({ ios, android, web: android }) as SymbolViewProps["name"];

type ReferenceTab = "Symbols" | "Formulas";

type ReferenceEntry = {
  id: string;
  symbol: string;
  name: string;
  unit: string;
  description: string;
  kind: ReferenceTab;
  expression?: string;
  formulaName?: string;
  usedIn?: string;
  inputsLabel?: string;
  output?: string;
  dependsOn?: string;
  source?: string;
};

const SYMBOLS: ReferenceEntry[] = [
  {
    id: "D",
    symbol: "D",
    name: "Diameter at breast height (DBH)",
    unit: "cm",
    description: "The diameter of a tree trunk measured at breast height.",
    kind: "Symbols",
    usedIn: "Compute",
  },
  {
    id: "H",
    symbol: "H",
    name: "Total tree height",
    unit: "m",
    description: "Optional measurement captured for an individual; current formulas do not use height.",
    kind: "Symbols",
  },
  {
    id: "rho",
    symbol: "ρ",
    name: "Wood density",
    unit: "g/cm³",
    description: "Wood density is not used by the formulas currently implemented in MassTrack.",
    kind: "Symbols",
  },
  {
    id: "BA",
    symbol: "BA",
    name: "Basal area",
    unit: "cm²",
    description: "The calculator uses diameter in centimetres. A 10 cm trunk has a basal area of 78.54 cm².",
    kind: "Symbols",
    expression: get_formula("basal_area")?.expression,
    usedIn: "Compute",
  },
  {
    id: "AGB",
    symbol: "AGB",
    name: "Above-ground biomass",
    unit: "kg",
    description: "Above-ground biomass is not currently calculated by MassTrack.",
    kind: "Symbols",
  },
  {"id":"BAᵢ","symbol":"BAᵢ","name":"Basal area of individual i","unit":"cm²","description":"The basal area for one measured individual.","kind":"Symbols"},
  {"id":"TBA","symbol":"TBA","name":"Total basal area","unit":"cm²","description":"The sum of the basal areas of all measured individuals.","kind":"Symbols"},
  {"id":"BĀ","symbol":"BĀ","name":"Average basal area","unit":"cm²","description":"The total basal area divided by the number of individuals.","kind":"Symbols"},
  {"id":"n","symbol":"n","name":"Number of individuals","unit":"count","description":"The number of individuals in the calculation.","kind":"Symbols"},
  {"id":"i","symbol":"i","name":"Individual index","unit":"none","description":"Identifies one individual in a sum.","kind":"Symbols"},
  {"id":"Σ","symbol":"Σ","name":"Summation","unit":"none","description":"Adds the value for each individual in the group.","kind":"Symbols"},
  {"id":"π","symbol":"π","name":"Pi","unit":"none","description":"The circle constant used to calculate basal area.","kind":"Symbols"},
];

const TABS: ReferenceTab[] = ["Symbols", "Formulas"];

export default function Formulas() {
  const c = useColors();
  const router = useRouter();

  const [searchFocused, setSearchFocused] = useState(false);
  const [query, setQuery] = useState("");
  const { category } = useLocalSearchParams<{ category?: string }>();
  const activeTab = TABS.find((tab) => tab === category) ?? "Formulas";
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const q = query.trim().toLocaleLowerCase().replaceAll("_", " ");
  const formulas: ReferenceEntry[] = find_formula("").map((formula) => ({
    id: formula.name,
    symbol: formula.symbol ?? "ƒ",
    name: formula.name === "add" ? "Total basal area" : formula.name === "average" ? "Average basal area" : "Basal area",
    unit: formula.unit ?? "",
    usedIn: "Compute",
    description: formula.description,
    kind: "Formulas",
    expression: formula.expression,
    formulaName: formula.name,
    inputsLabel: formula.inputsLabel,
    output: formula.output,
    dependsOn: formula.dependsOn,
    source: formula.source,
  }));
  const results = (activeTab === "Formulas" ? formulas : SYMBOLS).filter((entry) =>
    [entry.symbol, entry.name, entry.description, entry.unit, entry.expression, entry.inputsLabel, entry.output, entry.formulaName]
      .some((value) => value?.toLocaleLowerCase().replaceAll("_", " ").includes(q)),
  );

  return (
    <ScrollView
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View
        style={[
          styles.search,
          { backgroundColor: c.surface, borderColor: searchFocused ? c.accent : c.inputBorder, borderWidth: searchFocused ? 2 : 1 },
        ]}
      >
        <SymbolView
          name={icon("magnifyingglass", "search")}
          tintColor={c.muted}
          size={20}
        />
        <TextInput
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          value={query}
          onChangeText={setQuery}
          placeholder="Search symbol or formula"
          placeholderTextColor={c.muted}
          accessibilityLabel="Search symbol or formula"
          returnKeyType="search"
          autoCorrect={false}
          style={[styles.searchInput, { color: c.text }]}
        />
        {query.length > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            onPress={() => setQuery("")}
            style={styles.clearButton}
          >
            <SymbolView
              name={icon("xmark.circle.fill", "cancel")}
              tintColor={c.muted}
              size={20}
            />
          </Pressable>
        )}
      </View>

      <Text style={[styles.description, { color: c.muted }]}>Tap an entry to see its definition, units, or formula.</Text>

      <View accessibilityRole="tablist" style={styles.tabs}>
        {TABS.map((tab) => {
          const selected = activeTab === tab;

          return (
            <Pressable
              key={tab}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => {
                router.setParams({ category: tab });
                setExpandedId(null);
              }}
              style={[
                styles.tab,
                {
                  borderColor: selected ? c.accent : c.border,
                  backgroundColor: selected ? c.accent : c.surface,
                },
              ]}
            >
              <Text
                style={[
                  styles.tabText,
                  { color: selected ? c.onAccent : c.text },
                ]}
              >
                {tab}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[styles.resultCount, { color: c.muted }]}>
        {results.length} {results.length === 1 ? "entry" : "entries"}
      </Text>

      {activeTab === "Formulas" && (
        <View style={[styles.formulaFlow, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Text style={[styles.flowTitle, { color: c.text }]}>Calculation order</Text>
          <Text style={[styles.description, { color: c.muted }]}>
            Convert each DBH to centimetres → calculate that individual’s basal area → optionally total or average all basal areas. Editing a DBH recalculates its basal area and the dependent summaries. Height is recorded but is not used by these formulas.
          </Text>
        </View>
      )}

      <View style={styles.entries}>
        {results.map((entry) => {
          const expanded = expandedId === entry.id;

          return (
            <View
              key={entry.id}
              style={[
                styles.card,
                {
                  backgroundColor: c.surface,
                  borderColor: expanded ? c.text : c.border,
                },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                accessibilityLabel={`${entry.name}, ${expanded ? "collapse" : "expand"} definition`}
                onPress={() =>
                  setExpandedId((current) =>
                    current === entry.id ? null : entry.id,
                  )
                }
                style={styles.cardHeader}
              >
                <Text
                  style={[styles.symbol, { color: c.text }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {entry.symbol}
                </Text>

                <View style={styles.cardText}>
                  <Text
                    style={[styles.name, { color: c.text }]}
                    numberOfLines={2}
                  >
                    {entry.name}
                  </Text>
                  <Text
                    style={[styles.meta, { color: c.muted }]}
                    numberOfLines={2}
                  >
                    Unit: {entry.unit}
                  </Text>
                </View>

                <SymbolView
                  name={icon(
                    expanded ? "chevron.up" : "chevron.down",
                    expanded ? "expand_less" : "expand_more",
                  )}
                  tintColor={c.muted}
                  size={20}
                />
              </Pressable>

              {expanded && (
                <View style={styles.details}>
                  <Text style={[styles.description, { color: c.muted }]}>
                    {entry.description}
                  </Text>

                  {entry.expression && (
                    <View
                      style={[
                        styles.expression,
                        { backgroundColor: c.bg, borderColor: c.border },
                      ]}
                    >
                      <Text
                        style={[styles.expressionText, { color: c.text }]}
                      >
                        {entry.expression}
                      </Text>
                    </View>
                  )}

                  {entry.inputsLabel && (
                    <View style={styles.formulaDetails}>
                      <Text style={[styles.description, { color: c.muted }]}>
                        <Text style={[styles.detailLabel, { color: c.text }]}>Inputs: </Text>
                        {entry.inputsLabel}
                      </Text>
                      <Text style={[styles.description, { color: c.muted }]}>
                        <Text style={[styles.detailLabel, { color: c.text }]}>Output: </Text>
                        {entry.output}
                      </Text>
                      <Text style={[styles.description, { color: c.muted }]}>
                        <Text style={[styles.detailLabel, { color: c.text }]}>Depends on: </Text>
                        {entry.dependsOn}
                      </Text>
                      <Text style={[styles.description, { color: c.muted }]}>
                        <Text style={[styles.detailLabel, { color: c.text }]}>Source: </Text>
                        {entry.source}
                      </Text>
                    </View>
                  )}

                  {"formulaName" in entry && entry.formulaName && (
                    <View style={styles.example}>
                      <Text style={[styles.exampleTitle, { color: c.text }]}>
                        Example
                      </Text>
                      <Text style={[styles.description, { color: c.muted }]}>
                        {entry.formulaName === "add"
                          ? "add(2, 3, 5) = 10"
                          : entry.formulaName === "average"
                            ? "average(2, 4, 6) = 4"
                            : "10 cm diameter → 78.54 cm²"}
                      </Text>
                    </View>
                  )}

                  {entry.usedIn && (
                    <View style={styles.footer}>
                      <Text style={[styles.usedIn, { color: c.muted }]}>
                        Used in: {entry.usedIn}
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => router.navigate("/input")}
                        style={styles.openButton}
                      >
                        <Text style={[styles.openText, { color: c.text }]}>
                          Open Input
                        </Text>
                        <SymbolView
                          name={icon(
                            "arrow.right",
                            "arrow_forward",
                          )}
                          tintColor={c.text}
                          size={16}
                        />
                      </Pressable>
                    </View>
                  )}
                </View>
              )}
            </View>
          );
        })}

        {results.length === 0 && (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: c.surface, borderColor: c.border },
            ]}
          >
            <SymbolView
              name={icon("magnifyingglass", "search")}
              tintColor={c.muted}
              size={28}
            />
            <Text style={[styles.emptyTitle, { color: c.text }]}>
              No matching entries
            </Text>
            <Text style={[styles.description, { color: c.muted }]}>
              Try another name, symbol, or search term.
            </Text>
            <Pressable
              onPress={() => setQuery("")}
              accessibilityRole="button"
            >
              <Text style={[styles.openText, { color: c.text }]}>
                Clear search
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    alignSelf: "center",
    width: "100%",
    maxWidth: 920,
    padding: 16,
    gap: 14,
    paddingBottom: 32,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 8,
    paddingLeft: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    height: 48,
    fontSize: 14,
  },
  clearButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  tabs: { flexDirection: "row", gap: 8 },
  tab: { flex: 1, minHeight: 48, justifyContent: "center", alignItems: "center", borderWidth: 1, borderRadius: 8 },
  tabText: {
    fontSize: 14,
    fontWeight: "600",
  },
  resultCount: { fontSize: 13 },
  formulaFlow: { borderWidth: 1, borderRadius: 8, padding: 14, gap: 6 },
  flowTitle: { fontSize: 15, fontWeight: "700" },
  entries: {
    gap: 8,
  },
  card: {
    borderWidth: 1,
    borderRadius: 8,
    overflow: "hidden",
  },
  cardHeader: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 14,
  },
  symbol: {
    width: 42,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "700",
  },
  cardText: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: 15,
    fontWeight: "600",
  },
  meta: {
    fontSize: 13,
    lineHeight: 18,
  },
  details: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    gap: 10,
  },
  formulaDetails: { gap: 6 },
  detailLabel: { fontWeight: "600" },
  description: {
    fontSize: 14,
    lineHeight: 21,
  },
  expression: {
    borderWidth: 1,
    borderRadius: 6,
    padding: 12,
  },
  expressionText: {
    fontSize: 14,
  },
  example: {
    gap: 4,
  },
  exampleTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  footer: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 2,
  },
  usedIn: {
    fontSize: 13,
    flexShrink: 1,
  },
  openButton: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  openText: {
    fontSize: 13,
    fontWeight: "600",
  },
  emptyCard: {
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 8,
    padding: 24,
    gap: 10,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "600",
  },
});
