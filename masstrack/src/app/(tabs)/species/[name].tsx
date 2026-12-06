import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { get_species_info } from "@/dependencies/species/species";
import { useColors } from "@/theme";

const placeholder = require("@/assets/images/species-photo-placeholder.svg");
const photos: Partial<Record<string, number>> = {
  Narra: require("@/assets/images/species-narra.jpg"),
  Mahogany: require("@/assets/images/species-mahogany.jpg"),
  Gmelina: require("@/assets/images/species-gmelina.jpg"),
  Falcata: require("@/assets/images/species-falcata.jpg"),
  Platypus: require("@/assets/images/species-platypus.jpg"),
};

export default function SpeciesDetail() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const c = useColors();
  const species = typeof name === "string" ? get_species_info(name) : undefined;
  const photo = species && photos[species.species_name];

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={styles.content}>
      {species ? (
        <>
          <Image source={photo ?? placeholder} style={styles.photo} contentFit="cover"
            accessible={photo !== undefined} accessibilityLabel={species.species_name} />
          <View style={styles.names}>
            <Text accessibilityRole="header" style={[styles.name, { color: c.text }]}>{species.species_name}</Text>
            <Text style={[styles.body, { color: c.muted }]}>
              {species.scientific_name ?? "Scientific name unavailable"}
            </Text>
          </View>
          <View style={styles.description}>
            <Text accessibilityRole="header" style={[styles.heading, { color: c.text }]}>Description</Text>
            <Text style={[styles.body, { color: c.muted }]}>{species.desc}</Text>
          </View>
        </>
      ) : <Text style={[styles.body, { color: c.text }]}>Species not found.</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { width: "100%", maxWidth: 720, alignSelf: "center", padding: 16, gap: 24, paddingBottom: 32 },
  photo: { width: "100%", aspectRatio: 1, borderRadius: 12 },
  names: { gap: 6, alignItems: "center" },
  name: { fontSize: 24, lineHeight: 30, fontWeight: "600", textAlign: "center" },
  description: { gap: 10 },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: "600" },
  body: { fontSize: 14, lineHeight: 22 },
});
