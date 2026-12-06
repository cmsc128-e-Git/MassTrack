import { Image } from "expo-image";
import { Link } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SymbolView } from "expo-symbols";
import { find_species } from "@/dependencies/species/species";
import { useColors } from "@/theme";

const filters = [
  { label: "All", category: null },
  { label: "Trees", category: "Tree" },
  { label: "Shrubs", category: "Shrub" },
  { label: "Herbs", category: "Herb" },
  { label: "Grasses", category: "Grass" },
] as const;

export default function SpeciesLibrary() {
  const c = useColors();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]["category"]>(null);
  const results = find_species(query).filter((species) => filter === null || species.category === filter);

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={[styles.search, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Image source={require("@/assets/images/species-search.svg")} tintColor={c.muted} style={styles.searchIcon} />
        <TextInput value={query} onChangeText={setQuery} placeholder="Search common or scientific name"
          placeholderTextColor={c.muted} accessibilityLabel="Search common or scientific name"
          autoCorrect={false} style={[styles.searchInput, { color: c.text }]} />
        {query.length > 0 && (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery("")} style={styles.clearButton}>
            <SymbolView name={{ ios: "xmark.circle.fill", android: "cancel", web: "cancel" }} tintColor={c.muted} size={20} />
          </Pressable>
        )}
      </View>

      <View style={styles.filters}>
        {filters.map(({ label, category }) => {
          const selected = filter === category;
          return (
            <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected }}
              onPress={() => setFilter(category)}
              style={[styles.filter, { backgroundColor: selected ? c.accent : c.surface, borderColor: selected ? c.accent : c.border }]}>
              <Text style={{ color: selected ? c.onAccent : c.muted }}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[styles.hint, { color: c.text }]}>Select a species card to view information.</Text>
      <View style={styles.grid}>
        {results.map((species) => (
          <Link key={species.species_name} href={{ pathname: "/species/[name]", params: { name: species.species_name } }} asChild>
            <Pressable accessibilityRole="link" accessibilityLabel={`View ${species.species_name} details`}
              style={({ pressed }) => [styles.card, { backgroundColor: c.surface, borderColor: pressed ? c.accent : c.border }]}>
              <Text style={[styles.name, { color: c.text }]}>{species.species_name}</Text>
              {species.scientific_name && <Text style={[styles.scientific, { color: c.muted }]}>{species.scientific_name}</Text>}
              {species.category && <Text style={[styles.tag, { color: c.muted, backgroundColor: c.bg }]}>{species.category}</Text>}
            </Pressable>
          </Link>
        ))}
      </View>
      {results.length === 0 && <Text style={[styles.hint, { color: c.muted }]}>No matching species. Try another name or filter.</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { width: "100%", maxWidth: 920, alignSelf: "center", padding: 16, gap: 12, paddingBottom: 32 },
  search: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12 },
  searchIcon: { width: 16, height: 16 },
  searchInput: { flex: 1, minHeight: 44, fontSize: 14 },
  clearButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  filter: { minHeight: 44, justifyContent: "center", paddingHorizontal: 10, borderWidth: 1, borderRadius: 99 },
  hint: { fontSize: 14, lineHeight: 20 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12, marginTop: 16 },
  card: { width: "48%", minHeight: 158, justifyContent: "space-between", gap: 8, padding: 12, borderWidth: 1, borderRadius: 12 },
  name: { fontSize: 16, fontWeight: "600" },
  scientific: { fontSize: 13, fontStyle: "italic" },
  tag: { alignSelf: "flex-start", borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4, fontSize: 12 },
});
