import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { Linking, StyleSheet, Text, View } from "react-native";
import { readSpeciesPhoto, type Species } from "@/dependencies/species/species";
import { useColors } from "@/theme";

const STARR = "Photo by Forest & Kim Starr · CC BY 3.0 · Wikimedia Commons";
// Credits are also listed in assets/images/species-photo-credits.md.
const bundled = {
  "Mangifera indica": {
    source: require("../../assets/images/species/mango.jpg"),
    page: "https://commons.wikimedia.org/wiki/File:Starr_080417-4170_Mangifera_indica.jpg",
    credit: `${STARR} · resized`,
  },
  "Pterocarpus indicus": {
    source: require("../../assets/images/species/narra.jpg"),
    page: "https://commons.wikimedia.org/wiki/File:Starr-090818-4466-Pterocarpus_indicus-leaves_and_seedpods-Kihei-Maui_(24604886059).jpg",
    credit: `${STARR} · resized`,
  },
  "Terminalia catappa": {
    source: require("../../assets/images/species/talisay.jpg"),
    page: "https://commons.wikimedia.org/wiki/File:Starr_080608-7647_Terminalia_catappa.jpg",
    credit: `${STARR} · resized`,
  },
  "Swietenia macrophylla": {
    source: require("../../assets/images/species-mahogany.jpg"),
    page: "https://commons.wikimedia.org/wiki/File:Swietenia_macrophylla_kz01.jpg",
    credit: "Photo by Krzysztof Ziarnek, Kenraiz · CC BY-SA 4.0 · Wikimedia Commons",
  },
  "Gmelina arborea": {
    source: require("../../assets/images/species-gmelina.jpg"),
    page: "https://commons.wikimedia.org/wiki/File:Gmelina_Arborea.jpg",
    credit: "Photo by Abdurrazaq A.F.O · CC BY-SA 4.0 · Wikimedia Commons",
  },
  "Falcataria moluccana": {
    source: require("../../assets/images/species-falcata.jpg"),
    page: "https://commons.wikimedia.org/wiki/File:Starr_070402-6332_Falcataria_moluccana.jpg",
    credit: STARR,
  },
  "Ornithorhynchus anatinus": {
    source: require("../../assets/images/species-platypus.jpg"),
    page: "https://commons.wikimedia.org/wiki/File:Platypus_sighted_in_Broken_River,_Eungella_National_Park,_Queensland.jpg",
    credit: "Photo by Kimberly Melissa Booth · CC BY-SA 4.0 · Wikimedia Commons",
  },
};

export function SpeciesPhoto({ species, large = false }: {
  species: Pick<Species, "commonName" | "scientificName" | "photo">;
  large?: boolean;
}) {
  const c = useColors();
  const reference = bundled[species.scientificName as keyof typeof bundled];
  const source = species.photo ? readSpeciesPhoto(species.photo) : species.photo === undefined ? reference?.source : null;
  return (
    <View>
      {source ? (
        <Image
          accessibilityLabel={`Photo of ${species.commonName || species.scientificName}`}
          accessible={large}
          source={source}
          contentFit={large ? "contain" : "cover"}
          style={[large ? styles.large : styles.thumb, { backgroundColor: c.surface }]}
        />
      ) : (
        <View style={[styles.placeholder, large ? styles.largeEmpty : styles.thumb, { backgroundColor: c.bg, borderColor: c.border }]}>
          <SymbolView name={{ ios: "leaf", android: "eco", web: "eco" }} tintColor={c.accent} size={24} />
          {large && <Text style={{ color: c.muted }}>No photo</Text>}
        </View>
      )}
      {large && reference && species.photo === undefined && (
        <Text accessibilityRole="link" onPress={() => { void Linking.openURL(reference.page).catch(() => {}); }} style={[styles.credit, { color: c.muted }]}>
          {reference.credit}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  thumb: { width: 52, height: 52, borderRadius: 6 },
  large: { width: "100%", height: 240, borderRadius: 8 },
  placeholder: { alignItems: "center", justifyContent: "center", borderWidth: 1, gap: 6 },
  largeEmpty: { minHeight: 64, borderRadius: 8, flexDirection: "row" },
  credit: { minHeight: 44, paddingVertical: 10, fontSize: 12, textDecorationLine: "underline" },
});
