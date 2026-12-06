import { useSyncExternalStore } from "react";
import speciesData from "@/data/species.json";
import { createUuid } from "@/projects/model";
import { storage } from "@/storage";

type SpeciesFields = {
  commonName: string;
  scientificName: string;
  desc: string;
  traits: string[];
  photo?: string | null;
  category?: string;
};

export const SPECIES_CATEGORIES = ["Tree", "Shrub", "Herb", "Grass"] as const;

export type Species = SpeciesFields & {
  // Existing projects and drafts use the original catalog key.
  species_name: string;
};

const key = "masstrack.species.catalog";
const photoKey = (id: string) => `masstrack.species.photo.${id}`;
const normalize = (value: string) => value.trim().toLocaleLowerCase();
const builtIn = Object.entries(speciesData).map(([species_name, info]): Species => ({
  species_name,
  ...splitSpeciesName(species_name),
  ...info,
}));
const listeners = new Set<() => void>();
let catalog: Species[] | undefined;

export function splitSpeciesName(value: string) {
  const match = /^(.+?) \(([^()]+)\)$/.exec(value);
  return match ? { commonName: match[1], scientificName: match[2] } : { commonName: value, scientificName: "" };
}

function readCatalog(): Species[] {
  if (catalog) return catalog;
  try {
    const stored: unknown = JSON.parse(storage.getItemSync(key) ?? "null");
    if (Array.isArray(stored) && stored.every(isSpecies)) {
      // Species bundled after the user last saved still show up.
      const added = builtIn.filter((entry) => !stored.some((saved) => saved.species_name === entry.species_name));
      return (catalog = [...stored, ...added]);
    }
  } catch {
    // The bundled entries are available even if the saved catalog is unreadable.
  }
  return (catalog = builtIn);
}

function isSpecies(value: unknown): value is Species {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<Species>;
  return typeof record.species_name === "string" && typeof record.commonName === "string" &&
    typeof record.scientificName === "string" && typeof record.desc === "string" &&
    Array.isArray(record.traits) && record.traits.every((trait) => typeof trait === "string") &&
    (typeof record.photo === "string" || record.photo == null) &&
    (record.category === undefined || typeof record.category === "string");
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSpeciesCatalog() {
  return useSyncExternalStore(subscribe, readCatalog, () => builtIn);
}

export function saveSpecies(id: string | undefined, fields: SpeciesFields): Species {
  const current = readCatalog();
  const commonName = fields.commonName.trim();
  const scientificName = fields.scientificName.trim().replace(/\s+/g, " ");
  if (!commonName) throw new Error("Enter a common name or a field label.");
  const previous = id ? current.find((entry) => entry.species_name === id) : undefined;
  if (id && !previous) throw new Error("This species is unavailable.");
  if (current.some((entry) => entry.species_name !== id && normalize(entry.commonName) === normalize(commonName) &&
    normalize(entry.scientificName) === normalize(scientificName))) {
    throw new Error("That species is already in the library.");
  }
  const photoData = fields.photo?.startsWith("data:") ? fields.photo : undefined;
  const photo = photoData ? createUuid() : fields.photo;
  const record = { ...fields, commonName, scientificName, photo, species_name: id ?? createUuid() };
  const next = id ? current.map((entry) => entry.species_name === id ? record : entry) : [...current, record];
  try {
    if (photoData && photo) storage.setItemSync(photoKey(photo), photoData);
    storage.setItemSync(key, JSON.stringify(next));
  } catch {
    if (photoData && photo) removePhoto(photo);
    throw new Error("Species could not be saved on this device. Your edits are still here.");
  }
  if (previous?.photo && previous.photo !== photo) removePhoto(previous.photo);
  catalog = next;
  listeners.forEach((listener) => listener());
  return record;
}

function removePhoto(id: string) {
  try {
    storage.removeItemSync(photoKey(id));
  } catch {
    // Photo cleanup should never undo a successful catalog write.
  }
}

export function readSpeciesPhoto(photo: string) {
  if (photo.startsWith("data:")) return photo;
  try {
    return storage.getItemSync(photoKey(photo));
  } catch {
    return null;
  }
}

export function matchesSpecies(species: Species, query: string) {
  const search = normalize(query);
  return [species.commonName, species.scientificName, `${species.commonName} (${species.scientificName})`]
    .some((name) => normalize(name).includes(search));
}

export function find_species(name: string): Species[] {
  return readCatalog().filter((species) => matchesSpecies(species, name));
}

export function get_species_info(name: string, desc?: string): Species | undefined {
  const entries = readCatalog();
  const species = entries.find((record) => record.species_name === name) ??
    entries.find((record) => normalize(record.species_name) === normalize(name) ||
      normalize(`${record.commonName} (${record.scientificName})`) === normalize(name)) ??
    // Projects saved before scientific names were part of the key store just the common name ("Narra").
    entries.find((record) => normalize(record.commonName) === normalize(name));
  return species && (desc === undefined || normalize(species.desc).includes(normalize(desc))) ? species : undefined;
}

export function speciesLabel(id: string) {
  const species = get_species_info(id);
  if (!species) return id;
  return species.scientificName ? `${species.commonName} (${species.scientificName})` : species.commonName;
}
