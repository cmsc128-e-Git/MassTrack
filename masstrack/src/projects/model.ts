export type Organisms = {
  organisms_id: string;
  datablock_id: string;
  species: string[];
  equations: string[];
};

// One measured individual (a row in the data sheet). Units are normalized on save.
export type Entry = {
  entry_id: string;
  species: string;
  dbh_cm: number;
  height_m: number | null;
  // Legacy: rows saved before results existed. New rows keep basal area in results only.
  basal_area_cm2?: number;
  // Per-individual equation outputs, keyed by registry formula name (e.g. basal_area).
  results?: Record<string, number>;
  date_created: string;
};

export type SurveySite = {
  name: string;
  location: string;
  plotNumber: string;
  samplingMethod: string;
};

export function isSurveySite(value: unknown): value is SurveySite {
  if (typeof value !== "object" || value === null) return false;
  const site = value as Partial<SurveySite>;
  return typeof site.name === "string" && typeof site.location === "string" &&
    typeof site.plotNumber === "string" && typeof site.samplingMethod === "string";
}

export type Calculation = {
  site?: SurveySite;
  calculation_id: string;
  species: string;
  entry_ids: string[];
  equations: string[];
  results: Record<string, number[]>;
  date_created: string;
};

export type DataBlock = {
  datablock_id: string;
  project_id: string;
  organisms: Organisms;
  entries: Entry[];
  calculations?: Calculation[];
  sheet_summaries?: Record<string, Record<string, number>>;
};

export type Project = {
  project_id: string;
  name: string;
  date_created: string;
  date_last_edited: string;
  data_block: DataBlock;
};

export type ProjectDocument = {
  project: Project;
};

export function createProject(name: string, now = new Date()): ProjectDocument {
  const projectName = name.trim();
  if (!projectName) {
    throw new Error("Project name cannot be empty.");
  }

  const projectId = createUuid();
  const datablockId = createUuid();
  const timestamp = now.toISOString();

  return {
    project: {
      project_id: projectId,
      name: projectName,
      date_created: timestamp,
      date_last_edited: timestamp,
      data_block: {
        datablock_id: datablockId,
        project_id: projectId,
        organisms: {
          organisms_id: createUuid(),
          datablock_id: datablockId,
          species: [],
          equations: [],
        },
        entries: [],
      },
    },
  };
}

export function withUpdatedTimestamp(document: ProjectDocument, now = new Date()): ProjectDocument {
  return {
    project: {
      ...document.project,
      date_last_edited: now.toISOString(),
    },
  };
}

export function createUuid(): string {
  const cryptoApi = globalThis.crypto as Crypto & { randomUUID?: () => string } | undefined;
  if (cryptoApi?.randomUUID) {
    return cryptoApi.randomUUID();
  }

  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    const value = character === "x" ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}
