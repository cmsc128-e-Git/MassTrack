import { Text, type TextProps } from "react-native";
import { get_species_info, splitSpeciesName } from "@/dependencies/species/species";

export function ScientificName({ children, ...props }: TextProps & { children: string }) {
  return (
    <Text {...props}>
      {children.split(/(\s+)/).map((word, index) =>
        /^(?:sp\.|spp\.|cf\.|aff\.|subsp\.|var\.|f\.|×)$/i.test(word) ? word :
          <Text key={index} style={{ fontStyle: "italic" }}>{word}</Text>
      )}
    </Text>
  );
}

export function SpeciesName({ id, ...props }: TextProps & { id: string }) {
  const { commonName, scientificName } = get_species_info(id) ?? splitSpeciesName(id);
  return (
    <Text {...props}>
      {commonName}
      {scientificName ? <> (<ScientificName>{scientificName}</ScientificName>)</> : null}
    </Text>
  );
}
