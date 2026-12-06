import { storage } from "@/storage";

import { isSurveySite, type SurveySite } from "./model";

export type StepIndex = 0 | 1 | 2 | 3 | 4;

export type InputDraft = {
  site: SurveySite;
  step?: StepIndex;
  batchId?: string;
  species: string;
  individualCount: string;
  equations?: string[];
  individuals?: {
    dbh: string;
    height: string;
    dbhUnit: string;
    heightUnit: string;
  }[];
  measurements: {
    label: string;
    value: string | null;
    unit: string;
  }[];
};

const INPUT_KEY_PREFIX = "masstrack.project.input.";

export function saveInputDraft(projectId: string, draft: InputDraft): void {
  storage.setItemSync(`${INPUT_KEY_PREFIX}${projectId}`, JSON.stringify(draft));
}

export function loadInputDraft(projectId: string): InputDraft | null {
  const value = storage.getItemSync(`${INPUT_KEY_PREFIX}${projectId}`);
  if (value === null) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  if (!isLegacyInputDraft(parsed)) return null;

  return {
    step: ([0, 1, 2, 3, 4] as const).find((step) => step === parsed.step),
    batchId: typeof parsed.batchId === "string" ? parsed.batchId : undefined,
    site: isSurveySite(parsed.site)
      ? parsed.site
      : { name: "", location: "", plotNumber: "", samplingMethod: "Quadrat" },
    species: parsed.species,
    individualCount: typeof parsed.individualCount === "string" ? parsed.individualCount : "1",
    equations: Array.isArray(parsed.equations) && parsed.equations.every((equation) => typeof equation === "string")
      ? parsed.equations
      : undefined,
    individuals: isIndividualDrafts(parsed.individuals) ? parsed.individuals : undefined,
    measurements: parsed.measurements,
  };
}

type LegacyInputDraft = Pick<InputDraft, "species" | "measurements"> &
  Partial<Pick<InputDraft, "step" | "batchId" | "site" | "individualCount" | "equations" | "individuals">>;

function isLegacyInputDraft(value: unknown): value is LegacyInputDraft {
  if (typeof value !== "object" || value === null) return false;
  const draft = value as Partial<LegacyInputDraft>;
  return (
    typeof draft.species === "string" &&
    Array.isArray(draft.measurements) &&
    draft.measurements.every(
      (entry) =>
        typeof entry === "object" &&
        entry !== null &&
        typeof entry.label === "string" &&
        (typeof entry.value === "string" || entry.value === null) &&
        typeof entry.unit === "string",
    )
  );
}

function isIndividualDrafts(value: unknown): value is NonNullable<InputDraft["individuals"]> {
  return (
    Array.isArray(value) &&
    value.length <= 100 &&
    value.every(
      (individual) =>
        typeof individual === "object" &&
        individual !== null &&
        typeof individual.dbh === "string" &&
        typeof individual.height === "string" &&
        typeof individual.dbhUnit === "string" &&
        typeof individual.heightUnit === "string",
    )
  );
}
