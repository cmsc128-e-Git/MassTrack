import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Button } from "@/components/Button";
import { ScientificName } from "@/components/SpeciesName";
import { SpeciesPhoto } from "@/components/SpeciesPhoto";
import { matchesSpecies, useSpeciesCatalog } from "@/dependencies/species/species";
import { useColors } from "@/theme";

export default function SpeciesLibrary() {
  const c = useColors();
  const router = useRouter();
  const species = useSpeciesCatalog();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const results = species.filter((item) => matchesSpecies(item, query));

  return (
    <FlatList
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      data={results}
      keyExtractor={(item) => item.species_name}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text role="heading" style={[styles.title, { color: c.text }]}>Species library</Text>
          <View style={[styles.search, { backgroundColor: c.surface, borderColor: focused ? c.accent : c.inputBorder }]}>
            <SymbolView name={{ ios: "magnifyingglass", android: "search", web: "search" }} tintColor={c.muted} size={20} />
            <TextInput
              accessibilityLabel="Search by common or scientific name"
              placeholder="Search species"
              placeholderTextColor={c.muted}
              autoCorrect={false}
              returnKeyType="search"
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              value={query}
              onChangeText={setQuery}
              style={[styles.searchInput, { color: c.text }]}
            />
            {query !== "" && (
              <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery("")} style={styles.clear}>
                <SymbolView name={{ ios: "xmark.circle.fill", android: "cancel", web: "cancel" }} tintColor={c.muted} size={20} />
              </Pressable>
            )}
          </View>
          <Button variant="secondary" title="Add species" onPress={() => router.push({ pathname: "/species/[id]", params: { id: "new" } })} />
        </View>
      }
      ListEmptyComponent={<Text style={{ color: c.muted }}>No species match this search.</Text>}
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`View ${item.commonName}${item.scientificName ? `, ${item.scientificName}` : ""}`}
          onPress={() => router.push({ pathname: "/species/[id]", params: { id: item.species_name } })}
          style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.bg : c.surface, borderColor: c.border }]}
        >
          <SpeciesPhoto species={item} />
          <View style={styles.names}>
            <Text style={[styles.common, { color: c.text }]}>{item.commonName}</Text>
            {item.scientificName !== "" && <ScientificName style={{ color: c.muted }}>{item.scientificName}</ScientificName>}
          </View>
          <SymbolView name={{ ios: "chevron.right", android: "chevron_right", web: "chevron_right" }} tintColor={c.accent} size={20} />
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  content: { alignSelf: "center", width: "100%", maxWidth: 720, padding: 16, paddingBottom: 32, gap: 8 },
  header: { gap: 12, marginBottom: 4 },
  title: { fontSize: 24, fontWeight: "700" },
  search: { minHeight: 48, borderWidth: 1, borderRadius: 8, flexDirection: "row", alignItems: "center", paddingLeft: 12, gap: 8 },
  searchInput: { flex: 1, minHeight: 46, fontSize: 16, paddingRight: 8 },
  clear: { minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", minHeight: 72, borderRadius: 8, borderWidth: 1, padding: 10, gap: 12 },
  names: { flex: 1, gap: 3 },
  common: { fontSize: 16, fontWeight: "600" },
});
