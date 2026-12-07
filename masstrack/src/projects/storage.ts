import { storage } from "@/storage";
import { isSurveySite, withUpdatedTimestamp, type Entry, type Project, type ProjectDocument } from "./model";
import { recomputeDataBlock } from "./recompute";

const PROJECT_INDEX_KEY = "masstrack.projects.index";
const PROJECT_KEY_PREFIX = "masstrack.project.";
const ACTIVE_PROJECT_KEY = "masstrack.active-project";
const INPUT_DRAFT_KEY_PREFIX = "masstrack.project.input.";

export type DeletedEntrySnapshot = {
  entry: Entry;
  entryIndex: number;
  calculationPositions: { calculationId: string; index: number }[];
};

const PENDING_DELETE_KEY = "masstrack.pending-delete";

export type PendingDeletedEntry = {
  projectId: string;
  snapshot: DeletedEntrySnapshot;
  deletedAt: number;
};


export function savePendingDeletedEntry(
  projectId: string,
  snapshot: DeletedEntrySnapshot,
): void {
  const pending: PendingDeletedEntry = {
    projectId,
    snapshot,
    deletedAt: Date.now(),
  };

  storage.setItemSync(PENDING_DELETE_KEY, JSON.stringify(pending));
}

export function loadPendingDeletedEntry(): PendingDeletedEntry | null {
  const value = storage.getItemSync(PENDING_DELETE_KEY);
  if (!value) return null;

  try {
    const pending = JSON.parse(value) as PendingDeletedEntry;

    if (
      typeof pending.projectId !== "string" ||
      typeof pending.deletedAt !== "number" ||
      !pending.snapshot?.entry?.entry_id ||
      !Array.isArray(pending.snapshot.calculationPositions)
    ) {
      return null;
    }

    if (Date.now() - pending.deletedAt >= 10_000) {
      clearPendingDeletedEntry();
      return null;
    }

    return pending;
  } catch {
    return null;
  }
}

export function clearPendingDeletedEntry(): void {
  storage.setItemSync(PENDING_DELETE_KEY, "");
}

export function setActiveProjectId(projectId: string): void {
  storage.setItemSync(ACTIVE_PROJECT_KEY, projectId);
}

export function loadActiveProjectId(): string | null {
  return storage.getItemSync(ACTIVE_PROJECT_KEY);
}

export function deleteProject(projectId: string): void {
  const projectIds = readProjectIds().filter((id) => id !== projectId);

  // The Expo SQLite store exposes setItemSync/getItemSync at runtime.
  // Empty values are treated as missing by the project and draft readers.
  storage.setItemSync(projectKey(projectId), "");
  storage.setItemSync(`${INPUT_DRAFT_KEY_PREFIX}${projectId}`, "");
  storage.setItemSync(PROJECT_INDEX_KEY, JSON.stringify(projectIds));

  if (loadActiveProjectId() === projectId) {
    storage.setItemSync(ACTIVE_PROJECT_KEY, "");
  }
}

export function saveProject(document: ProjectDocument): ProjectDocument {
  const { project } = document;
  const projectId = project.project_id;
  const previous = loadProject(projectId);
  const data_block = recomputeDataBlock(project.data_block, previous?.project.data_block);
  const savedDocument = withUpdatedTimestamp({ project: { ...project, data_block } });
  const projectIds = readProjectIds();

  storage.setItemSync(projectKey(projectId), JSON.stringify(savedDocument));
  if (!projectIds.includes(projectId)) {
    storage.setItemSync(PROJECT_INDEX_KEY, JSON.stringify([...projectIds, projectId]));
  }

  return savedDocument;
}

export function renameProject(projectId: string, name: string): ProjectDocument {
  const document = loadProject(projectId);
  if (document === null) {
    throw new Error("Project not found.");
  }

  const projectName = name.trim();
  if (!projectName) {
    throw new Error("Project name cannot be empty.");
  }

  return saveProject({
    project: {
      ...document.project,
      name: projectName,
    },
  });
}

// Reads the latest saved copy before applying a change, so an older in-memory copy can't overwrite newer data.
export function updateProject(projectId: string, change: (project: Project) => Project): ProjectDocument | null {
  const document = loadProject(projectId);
  return document && saveProject({ project: change(document.project) });
}

export function updateEntryMeasurements(
  projectId: string,
  entryId: string,
  measurements: Pick<Entry, "dbh_cm" | "height_m">,
): ProjectDocument | null {
  const { dbh_cm, height_m } = measurements;
  if (!Number.isFinite(dbh_cm) || dbh_cm <= 0 ||
      (height_m !== null && (!Number.isFinite(height_m) || height_m <= 0))) {
    throw new Error("Enter a positive diameter and leave height blank or enter a positive height.");
  }
  return updateProject(projectId, (project) => {
    if (!project.data_block.entries.some((entry) => entry.entry_id === entryId)) {
      throw new Error("This entry is no longer in the project.");
    }
    return {
      ...project,
      data_block: {
        ...project.data_block,
        entries: project.data_block.entries.map((entry) =>
          entry.entry_id === entryId ? { ...entry, ...measurements } : entry,
        ),
      },
    };
  });
}

export function deleteEntry(
  projectId: string,
  entryId: string,
): DeletedEntrySnapshot | null {
  let snapshot: DeletedEntrySnapshot | null = null;

  const document = updateProject(projectId, (project) => {
    const entryIndex = project.data_block.entries.findIndex(
      (entry) => entry.entry_id === entryId,
    );

    if (entryIndex === -1) {
      throw new Error("This tree is no longer in the project.");
    }

    const entry = project.data_block.entries[entryIndex];

    const calculationPositions = (project.data_block.calculations ?? [])
      .flatMap((calculation) => {
        const index = calculation.entry_ids.indexOf(entryId);
        return index === -1
          ? []
          : [{ calculationId: calculation.calculation_id, index }];
      });

    snapshot = { entry, entryIndex, calculationPositions };

    return {
      ...project,
      data_block: {
        ...project.data_block,
        entries: project.data_block.entries.filter(
          (item) => item.entry_id !== entryId,
        ),
        calculations: project.data_block.calculations?.map((calculation) => ({
          ...calculation,
          entry_ids: calculation.entry_ids.filter((id) => id !== entryId),
        })),
      },
    };
  });

  if (!document) return null;
  return snapshot;
}

export function restoreDeletedEntry(
  projectId: string,
  snapshot: DeletedEntrySnapshot,
): ProjectDocument | null {
  return updateProject(projectId, (project) => {
    if (project.data_block.entries.some(
      (entry) => entry.entry_id === snapshot.entry.entry_id,
    )) {
      return project;
    }

    const entries = [...project.data_block.entries];
    entries.splice(
      Math.min(snapshot.entryIndex, entries.length),
      0,
      snapshot.entry,
    );

    const calculations = project.data_block.calculations?.map((calculation) => {
      const position = snapshot.calculationPositions.find(
        (item) => item.calculationId === calculation.calculation_id,
      );

      if (!position || calculation.entry_ids.includes(snapshot.entry.entry_id)) {
        return calculation;
      }

      const entry_ids = [...calculation.entry_ids];
      entry_ids.splice(
        Math.min(position.index, entry_ids.length),
        0,
        snapshot.entry.entry_id,
      );

      return { ...calculation, entry_ids };
    });

    return {
      ...project,
      data_block: {
        ...project.data_block,
        entries,
        calculations,
      },
    };
  });
}

export function loadProject(projectId: string): ProjectDocument | null {
  const value = storage.getItemSync(projectKey(projectId));
  return value === null ? null : parseProjectDocument(value);
}

export function loadProjects(): ProjectDocument[] {
  return readProjectIds()
    .map((projectId) => loadProject(projectId))
    .filter((document): document is ProjectDocument => document !== null);
}

function readProjectIds(): string[] {
  let indexed: string[] = [];
  try {
    const parsed: unknown = JSON.parse(storage.getItemSync(PROJECT_INDEX_KEY) ?? "");
    if (Array.isArray(parsed) && parsed.every((id): id is string => typeof id === "string")) {
      indexed = parsed;
    }
  } catch {
    // Missing or unreadable index: the stored projects below fill it in.
  }
  // Add saved projects the index lost: a bad index, or one an older version
  // overwrote with only the newest project. Deleted projects are stored empty, so they stay out.
  const missing = storage
    .getAllKeysSync()
    .filter((key) => key.startsWith(PROJECT_KEY_PREFIX) && !key.startsWith(INPUT_DRAFT_KEY_PREFIX))
    .map((key) => key.slice(PROJECT_KEY_PREFIX.length))
    .filter((projectId) => !indexed.includes(projectId) && loadProject(projectId) !== null);
  const projectIds = [...indexed, ...missing];
  // Save the repaired index so later reads don't parse these projects again.
  if (missing.length > 0) storage.setItemSync(PROJECT_INDEX_KEY, JSON.stringify(projectIds));
  return projectIds;
}

function parseProjectDocument(value: string): ProjectDocument | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  if (!isProjectDocument(parsed)) {
    return null;
  }
  // Projects saved before entries existed load with an empty table.
  const dataBlock = parsed.project.data_block;
  return { project: { ...parsed.project, data_block: { ...dataBlock, entries: dataBlock.entries ?? [] } } };
}

function isProjectDocument(value: unknown): value is ProjectDocument {
  if (!isRecord(value) || !isRecord(value.project)) return false;
  const project = value.project;
  if (!isRecord(project.data_block)) return false;
  const dataBlock = project.data_block;
  if (!isRecord(dataBlock.organisms)) return false;
  const organisms = dataBlock.organisms;

  return (
    typeof project.project_id === "string" &&
    typeof project.name === "string" &&
    typeof project.date_created === "string" &&
    typeof project.date_last_edited === "string" &&
    typeof dataBlock.datablock_id === "string" &&
    typeof dataBlock.project_id === "string" &&
    typeof organisms.organisms_id === "string" &&
    typeof organisms.datablock_id === "string" &&
    Array.isArray(organisms.species) &&
    organisms.species.every((species: unknown) => typeof species === "string") &&
    Array.isArray(organisms.equations) &&
    organisms.equations.every((equation: unknown) => typeof equation === "string") &&
    (dataBlock.entries === undefined || (Array.isArray(dataBlock.entries) && dataBlock.entries.every(isEntry))) &&
    (dataBlock.calculations === undefined || (Array.isArray(dataBlock.calculations) && dataBlock.calculations.every(isCalculation))) &&
    (dataBlock.sheet_summaries === undefined ||
      (isRecord(dataBlock.sheet_summaries) && Object.values(dataBlock.sheet_summaries).every(isNumberRecord)))
  );
}

function isEntry(value: unknown): value is Entry {
  return (
    isRecord(value) &&
    typeof value.entry_id === "string" &&
    typeof value.species === "string" &&
    typeof value.dbh_cm === "number" &&
    (typeof value.height_m === "number" || value.height_m === null) &&
    (value.basal_area_cm2 === undefined || typeof value.basal_area_cm2 === "number") &&
    typeof value.date_created === "string" &&
    (value.results === undefined || isNumberRecord(value.results))
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNumberRecord(value: unknown): value is Record<string, number> {
  return isRecord(value) && Object.values(value).every((item) => typeof item === "number");
}

function isCalculation(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.calculation_id === "string" &&
    (value.site === undefined || isSurveySite(value.site)) &&
    typeof value.species === "string" &&
    Array.isArray(value.entry_ids) &&
    value.entry_ids.every((id: unknown) => typeof id === "string") &&
    Array.isArray(value.equations) &&
    value.equations.every((equation: unknown) => typeof equation === "string") &&
    isRecord(value.results) &&
    Object.values(value.results).every(
      (results) => Array.isArray(results) && results.every((result: unknown) => typeof result === "number"),
    ) &&
    typeof value.date_created === "string"
  );
}

function projectKey(projectId: string): string {
  return `${PROJECT_KEY_PREFIX}${projectId}`;
}
