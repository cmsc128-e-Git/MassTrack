import { useLocalSearchParams, useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Button } from "@/components/Button";
import { ScientificName } from "@/components/SpeciesName";
import { SpeciesPhoto } from "@/components/SpeciesPhoto";
import { saveSpecies, SPECIES_CATEGORIES, type Species, useSpeciesCatalog } from "@/dependencies/species/species";
import { useColors } from "@/theme";

export default function SpeciesDetail() {
  const { id, fromProject, saved } = useLocalSearchParams<{ id: string; fromProject?: string; saved?: string }>();
  const items = useSpeciesCatalog();
  const species = items.find((item) => item.species_name === id);
  return <Detail key={id} id={id} species={species} fromProject={fromProject} newlySaved={saved === "1"} />;
}

function Detail({ id, species, fromProject, newlySaved }: { id: string; species?: Species; fromProject?: string; newlySaved: boolean }) {
  const c = useColors();
  const router = useRouter();
  const adding = id === "new";
  const [form, setForm] = useState<{ commonName: string; scientificName: string; desc: string; traits: string; photo?: string | null; category?: string }>();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(newlySaved);
  const showEditor = adding || form !== undefined;
  const draft = form ?? { commonName: "", scientificName: "", desc: "", traits: "", photo: undefined };

  function back() {
    if (fromProject) {
      router.dismissTo("/species");
      router.navigate({ pathname: "/input", params: { projectId: fromProject } });
    } else if (router.canGoBack()) router.back();
    else router.replace("/species");
  }

  function save() {
    try {
      const entry = saveSpecies(adding ? undefined : species?.species_name, {
        ...draft,
        desc: draft.desc.trim(),
        traits: Array.from(new Set(draft.traits.split("\n").map((trait) => trait.trim()).filter(Boolean))),
      });
      if (adding) {
        if (fromProject) back();
        else router.replace({ pathname: "/species/[id]", params: { id: entry.species_name, saved: "1" } });
      } else {
        setForm(undefined);
        setError("");
        setSaved(true);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save species.");
    }
  }

  async function choosePhoto() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [4, 3], base64: true, quality: 0.35 });
      if (result.canceled) return;
      const photo = result.assets[0].base64;
      // shortcut: Limit each thumbnail for offline key-value storage, use files for full-size photos.
      if (!photo || photo.length > 750_000) {
        setError("This photo is too large. Choose a smaller photo.");
        return;
      }
      setForm((current) => ({ ...(current ?? draft), photo: `data:image/jpeg;base64,${photo}` }));
      setError("");
    } catch {
      setError("Could not open this photo. Choose another photo or save the species without it.");
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={[styles.screen, { backgroundColor: c.bg }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.back}>
          <Button title={fromProject ? "Back to Input" : "Back to library"} variant="secondary" onPress={back} />
        </View>
        {showEditor ? (
          <>
            <Text role="heading" style={[styles.title, { color: c.text }]}>{adding ? "Add species" : "Edit species"}</Text>
            <SpeciesPhoto species={{ commonName: draft.commonName, scientificName: draft.scientificName, photo: draft.photo }} large />
            <View style={styles.actions}>
              <Button title={draft.photo ? "Replace photo" : "Choose photo"} variant="secondary" onPress={choosePhoto} />
              {draft.photo && <Button title="Remove photo" variant="secondary" onPress={() => setForm({ ...draft, photo: null })} />}
            </View>
            {([
              ["commonName", "Common name or field label", "e.g. Mango", false],
              ["scientificName", "Scientific name (optional)", "e.g. Mangifera indica", false],
              ["desc", "Description (optional)", "Add identifying details", true],
              ["traits", "Traits (optional)", "Enter one trait per line", true],
            ] as const).map(([field, label, placeholder, multiline]) => (
              <View key={field} style={styles.field}>
                <Text style={[styles.label, { color: c.text }]}>{label}</Text>
                <TextInput
                  accessibilityLabel={label}
                  placeholder={placeholder}
                  placeholderTextColor={c.muted}
                  value={draft[field]}
                  onChangeText={(value) => setForm({ ...draft, [field]: value })}
                  multiline={multiline}
                  autoCorrect={field !== "scientificName"}
                  style={[styles.input, multiline && styles.multiline, { color: c.text, backgroundColor: c.surface, borderColor: c.inputBorder }]}
                />
              </View>
            ))}
            <View style={styles.field}>
              <Text style={[styles.label, { color: c.text }]}>Category (optional)</Text>
              <View style={styles.actions}>
                {SPECIES_CATEGORIES.map((category) => {
                  const selected = draft.category === category;
                  return (
                    <Pressable key={category} accessibilityRole="button" accessibilityState={{ selected }}
                      onPress={() => setForm({ ...draft, category: selected ? undefined : category })}
                      style={[styles.chip, { backgroundColor: selected ? c.accent : c.surface, borderColor: selected ? c.accent : c.border }]}>
                      <Text style={{ color: selected ? c.onAccent : c.muted }}>{category}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            {error !== "" && <Text role="alert" style={{ color: c.error }}>{error}</Text>}
            <Button title="Save species" onPress={save} />
            <Button title="Cancel" variant="secondary" onPress={adding ? back : () => { setForm(undefined); setError(""); }} />
          </>
        ) : species ? (
          <>
            <SpeciesPhoto species={species} large />
            <View style={styles.field}>
              <Text role="heading" style={[styles.title, { color: c.text }]}>{species.commonName}</Text>
              {species.scientificName !== "" && <ScientificName style={[styles.scientific, { color: c.muted }]}>{species.scientificName}</ScientificName>}
              {species.category && <Text style={[styles.body, { color: c.muted }]}>{species.category}</Text>}
            </View>
            <Text style={[styles.body, { color: c.text }]}>{species.desc || "No description recorded."}</Text>
            {species.traits.length > 0 && (
              <View style={styles.field}>
                <Text role="heading" style={[styles.label, { color: c.text }]}>Identifying traits</Text>
                {species.traits.map((trait, index) => <Text key={index} style={[styles.body, { color: c.text }]}>• {trait}</Text>)}
              </View>
            )}
            {saved && <Text accessibilityLiveRegion="polite" style={{ color: c.accent }}>Species saved on this device.</Text>}
            <Button title="Edit species" variant="secondary" onPress={() => {
              setSaved(false);
              setForm({ ...species, traits: species.traits.join("\n") });
            }} />
          </>
        ) : (
          <Text style={{ color: c.muted }}>This species is unavailable.</Text>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { alignSelf: "center", width: "100%", maxWidth: 640, padding: 16, paddingBottom: 32, gap: 16 },
  back: { alignSelf: "flex-start" },
  title: { fontSize: 24, fontWeight: "700" },
  scientific: { fontSize: 17 },
  body: { fontSize: 15, lineHeight: 22 },
  field: { gap: 6 },
  label: { fontSize: 15, fontWeight: "600" },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, fontSize: 16 },
  multiline: { minHeight: 80, paddingVertical: 10, textAlignVertical: "top" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderWidth: 1, borderRadius: 99 },
});
