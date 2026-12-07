import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Button } from "@/components/Button";
import { toCsv } from "@/csv";
import { canChooseExportFolder, chooseExportFolder, exportFolderLabel, saveFile } from "@/saveFile";
import { toXlsx } from "@/xlsx";
import { get_formula } from "@/dependencies/formulas/registry";
import { SpeciesName } from "@/components/SpeciesName";
import { speciesLabel } from "@/dependencies/species/species";
import type { Entry, ProjectDocument, SurveySite } from "@/projects/model";
import { calculateSheetSummaries, entryResults } from "@/projects/recompute";
import {
  clearPendingDeletedEntry,
  loadActiveProjectId,
  loadPendingDeletedEntry,
  loadProject,
  restoreDeletedEntry,
  setActiveProjectId,
  type DeletedEntrySnapshot,
} from "@/projects/storage";
import { sortRows, type Cell, type Direction } from "@/sortRows";
import { useColors } from "@/theme";

type Column = { label: string; width?: number; value: (entry: Entry, index: number) => Cell; formula?: string };

// Equations that summarize a whole column; shown as footer rows when the project uses them.
const SUMMARIES = [
  { name: "add", label: "Total (all rows)" },
  { name: "average", label: "Mean (all rows)" },
];

const MEASURED_COLUMNS: Column[] = [
  { label: "#", width: 44, value: (_, index) => index + 1 },
  { label: "Species", value: (entry) => speciesLabel(entry.species) },
  // Widths leave room for the sort arrow so headers stay on one line.
  { label: "DBH (cm)", width: 96, value: (entry) => entry.dbh_cm },
  { label: "H (m)", width: 80, value: (entry) => entry.height_m },
];

// One column per formula any row has a result for, labelled from the formula registry.
function resultColumns(entries: Entry[]): Column[] {
  const names = new Set(entries.flatMap((entry) => Object.keys(entryResults(entry))));
  return [...names].map((name) => {
    const formula = get_formula(name);
    const label = formula?.symbol ? `${formula.symbol}${formula.unit ? ` (${formula.unit})` : ""}*` : name;
    return { label, width: 96, formula: name, value: (entry) => entryResults(entry)[name] ?? null };
  });
}

// Up to 2 decimals without padding, so 0.05 m stays 0.05 instead of rounding to 0.1.
const format = (cell: Cell) =>
  cell === null ? "—" : typeof cell === "number" ? cell.toLocaleString(undefined, { maximumFractionDigits: 2 }) : cell;

// The project named in the URL, otherwise the last project selected on the dashboard.
function pickProject(projectId?: string): ProjectDocument | null {
  const activeProjectId = projectId ?? loadActiveProjectId();
  return activeProjectId ? loadProject(activeProjectId) : null;
}

export default function Sheet() {
  const c = useColors();
  const compact = useWindowDimensions().width < 680;
  const [grid, setGrid] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const router = useRouter();
  const { projectId } = useLocalSearchParams<{ projectId?: string }>();
  const [document, setDocument] = useState<ProjectDocument | null>(null);
  const [sort, setSort] = useState<{ label: string; direction: Direction } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [exportOpen, setExportOpen] = useState(false);
  const [exportFolder, setExportFolder] = useState<string | null>(null);
  const pendingExport = useRef<"xlsx" | "csv" | null>(null);
  const [pendingUndo, setPendingUndo] = useState<{
    projectId: string;
    snapshot: DeletedEntrySnapshot;
    deletedAt: number;
  } | null>(null);
  const [secondsRemaining, setSecondsRemaining] = useState(10);
  const [restoreToast, setRestoreToast] = useState(false);

  // Tabs stay mounted, so reload every time the Sheet tab comes into view to show newly saved rows.
  useFocusEffect(
    useCallback(() => {
      const next = pickProject(projectId);
      if (next) setActiveProjectId(next.project.project_id);
      setDocument(next);
      setFeedback("");

      const pending = loadPendingDeletedEntry();

      if (pending && pending.projectId === next?.project.project_id) {
        setPendingUndo(pending);
        setSecondsRemaining(
          Math.max(
            0,
            Math.ceil((pending.deletedAt + 10_000 - Date.now()) / 1000),
          ),
        );
      } else {
        setPendingUndo(null);
      }
    }, [projectId]),
  );

  // Keep the undo countdown running while the deletion popup is visible.
  useEffect(() => {
    if (!pendingUndo) return;

    const updateCountdown = () => {
      const remaining = Math.max(
        0,
        Math.ceil((pendingUndo.deletedAt + 10_000 - Date.now()) / 1000),
      );

      setSecondsRemaining(remaining);

      if (remaining <= 0) {
        clearPendingDeletedEntry();
        setPendingUndo(null);
      }
    };

    updateCountdown();

    const interval = setInterval(updateCountdown, 250);

    return () => clearInterval(interval);
  }, [pendingUndo]);

  // Automatically dismiss the restoration success popup.
  useEffect(() => {
    if (!restoreToast) return;

    const timeout = setTimeout(() => {
      setRestoreToast(false);
    }, 3000);

    return () => clearTimeout(timeout);
}, [restoreToast]);

  // Restore the deleted tree and its original calculation memberships.
  function undoDelete() {
    if (!pendingUndo) return;

    try {
      const restored = restoreDeletedEntry(
        pendingUndo.projectId,
        pendingUndo.snapshot,
      );

      if (!restored) {
        throw new Error("Unable to restore the deleted tree.");
      }

      setDocument(restored);
      clearPendingDeletedEntry();
      setPendingUndo(null);
      setRestoreToast(true);
    } catch (error) {
      setFeedback(
        error instanceof Error
          ? error.message
          : "Unable to restore the deleted tree.",
      );
    }
  }

  if (!document) {
    return (
      <View style={[styles.emptyScreen, { backgroundColor: c.bg }]}>
        <View style={styles.empty}>
          <Text style={[styles.emptyTitle, { color: c.text }]}>No project yet</Text>
          <Text style={[styles.note, styles.emptyNote, { color: c.muted }]}>Create a project from the Projects tab to start recording data.</Text>
          <View style={styles.primaryAction}>
            <Button title="Go to projects" onPress={() => router.navigate("/")} />
          </View>
        </View>
      </View>
    );
  }

  const { project } = document;
  const entries = project.data_block.entries;
  const calculations = project.data_block.calculations ?? [];
  const sites = new Map<string, SurveySite>();
  for (const batch of calculations) {
    if (batch.site) for (const id of batch.entry_ids) sites.set(id, batch.site);
  }
  const results = resultColumns(entries);
  const columns = [...MEASURED_COLUMNS, ...results];
  const summaries = SUMMARIES.filter(({ name }) => project.data_block.organisms.equations.includes(name));
  const summaryValues = project.data_block.sheet_summaries ??
    calculateSheetSummaries(project.data_block.organisms.equations, entries);
  const addEntry = () => router.push({ pathname: "/input", params: { projectId: project.project_id } });

  // Each row keeps its original index, so "#" stays the entry number and sorting by "#" restores entry order.
  const sortColumn = columns.find((column) => column.label === sort?.label);
  const indexed = entries.map((entry, index) => ({ entry, index }));
  const rows = sort && sortColumn ? sortRows(indexed, ({ entry, index }) => sortColumn.value(entry, index), sort.direction) : indexed;
  // First tap sorts ascending; tapping the same header again flips the direction.
  const toggleSort = (label: string) =>
    setSort(sort?.label === label && sort.direction === "asc" ? { label, direction: "desc" } : { label, direction: "asc" });

  const selectedEntry = rows.find(({ entry }) => entry.entry_id === selected);

  function editEntry(entry: Entry) {
    router.push({ pathname: "/sheet/[id]", params: { id: entry.entry_id, projectId: project.project_id } });
  }

  function openExport() {
    if (entries.length === 0) setFeedback("Nothing to export yet. Add an entry in Input first.");
    else {
      setExportFolder(exportFolderLabel());
      setExportOpen(true);
    }
  }

  // The picker opens on top of this popup, so the folder can change without closing it.
  async function changeFolder() {
    try {
      const folder = await chooseExportFolder();
      if (folder !== null) setExportFolder(folder);
    } catch (error) {
      setExportOpen(false);
      setFeedback(error instanceof Error ? error.message : "Unable to open the folder picker.");
    }
  }

  function chooseFormat(format: "xlsx" | "csv") {
    setExportOpen(false);
    // iOS cannot open the Files picker while this popup is still closing, so wait for onDismiss there.
    if (Platform.OS === "ios") pendingExport.current = format;
    else void exportSheet(format);
  }

  // Exports the table as shown: current sort order, raw numbers, and the summary rows.
  async function exportSheet(format: "xlsx" | "csv") {
    const table: Cell[][] = [
      columns.map((column) => column.label.replace(/\*$/, "")),
      ...rows.map(({ entry, index }) => columns.map((column) => column.value(entry, index))),
      ...summaries.map(({ name, label }) =>
        columns.map((column, i) => (i === 1 ? label : column.formula ? summaryValues[name]?.[column.formula] ?? null : null))),
    ];
    try {
      // Local date, not toISOString(): UTC would stamp yesterday on early-morning exports in the Philippines.
      const now = new Date();
      const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      const fileName = `${project.name.trim().replace(/[^\w-]+/g, "-") || "sheet"}_${date}.${format}`;
      const folder = format === "xlsx"
        ? await saveFile(fileName, toXlsx(table), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        : await saveFile(fileName, toCsv(table), "text/csv");
      if (folder !== null) setFeedback(`Saved ${fileName} to ${folder}.`);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Unable to export the sheet.");
    }
  }

  // Species stretches to fill wide screens; every other column keeps a fixed width so rows line up.
  // # and Species stay put while the table scrolls sideways: they move right by the scroll distance,
  // on top of the other cells and filled with the row's colour so scrolled cells slide under them.
  const cellStyle = (column: Column, i: number, rowColor: string, stickyX: StickyX) => [
    styles.cell,
    // On phones Species is capped (long names end in "…") so the frozen columns leave room for the data.
    column.width ? { width: column.width } : compact ? styles.speciesCompact : styles.speciesCell,
    i !== 1 && styles.numericCell,
    column.formula && [styles.calculated, { backgroundColor: c.bg }],
    i < 2 && { transform: [{ translateX: stickyX }], zIndex: 1, backgroundColor: rowColor },
    i === 1 && [styles.frozenEdge, { borderColor: c.border }],
  ];

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.heading}>
          <Text style={[styles.projectName, { color: c.text }]} numberOfLines={1}>{project.name}</Text>
          <Text style={[styles.note, { color: c.muted }]}>
            {entries.length} {entries.length === 1 ? "entry" : "entries"} · saved on this device
          </Text>
        </View>

        {compact && entries.length > 0 && <Button variant="secondary" title={grid ? "Show individual cards" : "Show sortable grid"} onPress={() => setGrid(!grid)} />}
        {entries.length === 0 ? (
          <Text style={[styles.note, { color: c.muted }]}>No entries yet. Measure an individual in Input to add the first row.</Text>
        ) : compact && !grid ? (
          <View style={styles.mobileEntries}>
            {rows.map(({entry, index}) => {
              const expanded = expandedId === entry.entry_id;
              const site = sites.get(entry.entry_id);
              return (
                <View key={entry.entry_id} style={[styles.mobileEntry, { borderColor: c.border, backgroundColor: c.surface }]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                    onPress={() => setExpandedId(expanded ? null : entry.entry_id)}
                    style={({ pressed }) => [styles.entryBody, { opacity: pressed ? 0.7 : 1 }]}
                  >
                    <Text style={[styles.calculationTitle, { color: c.text }]}>{index + 1}. <SpeciesName id={entry.species} /></Text>
                    <View style={styles.metrics}>
                      <Text style={{ color: c.text }}>DBH {format(entry.dbh_cm)} cm</Text>
                      <Text style={{ color: c.text }}>Basal area {format(entryResults(entry).basal_area ?? null)} cm²</Text>
                    </View>
                    <Text style={{ color: c.accent }}>{expanded ? "Hide details" : "Show details"}</Text>
                  </Pressable>
                  {expanded && (
                    <View style={styles.entryDetails}>
                      <Button title={`Edit tree ${index + 1}`} onPress={() => editEntry(entry)} />
                      <Text style={{ color: c.text }}>{site ? site.name + " · Plot " + site.plotNumber : "Site not recorded"}</Text>
                      {site && <Text style={{ color: c.muted }}>{site.location} · {site.samplingMethod}</Text>}
                      <Text style={{ color: c.muted }}>Height {entry.height_m === null ? "not recorded" : entry.height_m + " m"}</Text>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        ) : (
          <SideScroll>{(stickyX) => (
            <View style={[styles.table, { borderColor: c.border }]}>
              <View role="row" style={[styles.row, { backgroundColor: c.bg, borderColor: c.border }]}>
                {columns.map((column, i) => {
                  const direction = sort?.label === column.label ? sort.direction : null;
                  return (
                    <Animated.Text
                      key={column.label}
                      role="columnheader"
                      onPress={() => toggleSort(column.label)}
                      aria-label={`${column.label}${direction ? `, sorted ${direction === "asc" ? "ascending" : "descending"}` : ""}. Tap to sort.`}
                      style={[cellStyle(column, i, c.bg, stickyX), styles.header, { color: direction ? c.accent : c.text }]}
                    >
                      {column.label}{direction === "asc" ? " ↑" : direction === "desc" ? " ↓" : ""}
                    </Animated.Text>
                  );
                })}
              </View>
              {rows.map(({ entry, index }) => (
                <Pressable
                  key={entry.entry_id}
                  role="button"
                  accessibilityLabel={`Tree ${index + 1}, ${speciesLabel(entry.species)}, DBH ${entry.dbh_cm} centimetres`}
                  accessibilityState={{ selected: selected === entry.entry_id }}
                  accessibilityHint={selected === entry.entry_id ? "Open the editor" : "Select to edit this tree"}
                  onPress={() => selected === entry.entry_id ? editEntry(entry) : setSelected(entry.entry_id)}
                  style={({ pressed }) => [styles.row, { backgroundColor: selected === entry.entry_id || pressed ? c.bg : c.surface, borderColor: selected === entry.entry_id ? c.accent : c.border }]}
                >
                  {({ pressed }) => columns.map((column, i) => (
                    <Animated.Text key={column.label} numberOfLines={1} style={[cellStyle(column, i, selected === entry.entry_id || pressed ? c.bg : c.surface, stickyX), { color: c.text }]}>
                      {i === 1 ? <SpeciesName id={entry.species} /> : format(column.value(entry, index))}
                    </Animated.Text>
                  ))}

                </Pressable>
              ))}
              {summaries.map(({ name, label }) => (
                <View key={name} role="row" style={[styles.row, { backgroundColor: c.bg, borderColor: c.border }]}>
                  {columns.map((column, i) => {
                    const cell = i === 1 ? label : column.formula ? summaryValues[name]?.[column.formula] ?? null : "";
                    return (
                      <Animated.Text key={column.label} numberOfLines={1} style={[cellStyle(column, i, c.bg, stickyX), styles.header, { color: c.text }]}>
                        {format(cell)}
                      </Animated.Text>
                    );
                  })}
                </View>
              ))}
            </View>
          )}</SideScroll>
        )}

        {entries.length > 0 && (!compact || grid) && (
          selectedEntry ? <Button title={`Edit selected tree · ${selectedEntry.index + 1}`} variant="secondary" onPress={() => editEntry(selectedEntry.entry)} /> :
            <Text style={[styles.note, { color: c.muted }]}>Select a row to edit its measurements.</Text>
        )}

        {results.map(({ formula }) => {
          const definition = formula ? get_formula(formula) : undefined;
          return definition?.expression ? (
            <Text key={formula} style={[styles.note, { color: c.muted }]}>* Calculated: {definition.expression}. Read-only; add rows in Input.</Text>
          ) : null;
        })}
        {calculations.length > 0 && (
          <View style={styles.calculations}>
            <Text style={[styles.sectionTitle, { color: c.text }]}>Saved calculations</Text>
            {calculations.map((calculation) => (
              <View key={calculation.calculation_id} style={[styles.calculation, { borderColor: c.border }]}>
                <Text style={[styles.calculationTitle, { color: c.text }]}>
                  <SpeciesName id={calculation.species} /> · {calculation.entry_ids.length} {calculation.entry_ids.length === 1 ? "individual" : "individuals"}
                </Text>
                <Text style={{ color: c.text }}>{siteLabel(calculation.site)}</Text>
                {calculation.site && <Text style={{ color: c.muted }}>{calculation.site.location} · {calculation.site.samplingMethod}</Text>}
                {calculation.equations.map((equation) => {
                  const values = calculation.results[equation] ?? [];
                  const label = equation === "basal_area"
                    ? "Basal area per individual"
                    : equation === "average"
                      ? "Average basal area"
                      : equation === "add"
                        ? "Total basal area"
                        : equation;
                  const value = equation === "basal_area"
                    ? values.map((result) => result.toFixed(2)).join(", ")
                    : values[0]?.toFixed(2) ?? "—";
                  return <Text key={equation} style={[styles.calculationResult, { color: c.muted }]}>{label}: {value} cm²</Text>;
                })}
              </View>
            ))}
          </View>
        )}
        <View style={styles.primaryAction}>
          <Button title="+ Add entry" onPress={addEntry} />
        </View>
        <View style={styles.primaryAction}>
          <Button title="Export ▾" variant="secondary" onPress={openExport} />
        </View>
        {feedback !== "" && <Text accessibilityLiveRegion="polite" style={[styles.note, { color: c.text }]}>{feedback}</Text>}
        <Modal
          visible={exportOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setExportOpen(false)}
          onDismiss={() => {
            const format = pendingExport.current;
            pendingExport.current = null;
            if (format) void exportSheet(format);
          }}
        >
          <View style={styles.modalOverlay}>
            <View role="dialog" aria-label="Export sheet" style={[styles.modal, { backgroundColor: c.surface }]}>
              <Text style={[styles.sectionTitle, { color: c.text }]}>Export sheet</Text>
              <View style={[styles.folderRow, { borderColor: c.border }]}>
                <View style={styles.folderText}>
                  <Text style={[styles.note, { color: c.muted }]}>Save to</Text>
                  <Text numberOfLines={2} style={[styles.note, { color: c.text, fontWeight: "600" }]}>
                    {exportFolder ?? "Not set · you'll choose a folder on first export"}
                  </Text>
                </View>
                {canChooseExportFolder && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={exportFolder ? `Change export folder, currently ${exportFolder}` : "Choose export folder"}
                    onPress={changeFolder}
                    style={styles.folderChange}
                  >
                    <Text style={[styles.note, { color: c.accent, fontWeight: "600" }]}>{exportFolder ? "Change" : "Choose"}</Text>
                  </Pressable>
                )}
              </View>
              <Text style={[styles.note, { color: c.muted }]}>Choose a file format.</Text>
              <Button title="Excel (.xlsx)" onPress={() => chooseFormat("xlsx")} />
              <Button title="CSV (.csv)" variant="secondary" onPress={() => chooseFormat("csv")} />
              <Pressable accessibilityRole="button" onPress={() => setExportOpen(false)} style={styles.modalCancel}>
                <Text style={[styles.note, { color: c.text, fontWeight: "600" }]}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      </ScrollView>

      {pendingUndo && (
        <View
          style={[
            styles.undoToast,
            {
              backgroundColor: c.surface,
              borderColor: c.border,
            },
          ]}
          accessibilityLiveRegion="polite"
        >
          <View style={styles.undoToastContent}>
            <View style={styles.undoToastText}>
              <Text style={[styles.undoToastTitle, { color: c.text }]}>
                Tree {pendingUndo.snapshot.entryIndex + 1} deleted
              </Text>
              <Text style={[styles.note, { color: c.muted }]}>
                You can undo this action within {secondsRemaining}s.
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Undo tree deletion"
              onPress={undoDelete}
              style={styles.undoButton}
            >
              <Text style={[styles.undoButtonText, { color: c.accent }]}>
                UNDO
              </Text>
            </Pressable>
          </View>
          <View style={styles.undoProgressBackground}>
            <View
              style={[
                styles.undoProgress,
                {
                  width: `${(secondsRemaining / 10) * 100}%`,
                  backgroundColor: c.accent,
                },
              ]}
            />
          </View>
        </View>
      )}

      {restoreToast && (
        <View
          style={[
            styles.undoToast,
            {
              backgroundColor: c.surface,
              borderColor: c.border,
            },
          ]}
          accessibilityLiveRegion="polite"
        >
          <View style={styles.undoToastContent}>
            <View style={styles.undoToastText}>
              <Text style={[styles.undoToastTitle, { color: c.text }]}>
                Tree restored successfully
              </Text>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

type StickyX = Animated.AnimatedInterpolation<number>;

// The grid's sideways scroller. It owns the scroll offset, so the offset starts at 0 whenever the grid
// mounts (e.g. after switching to cards and back) and the frozen columns line up with a fresh scroll.
function SideScroll({ children }: { children: (stickyX: StickyX) => ReactNode }) {
  // useState keeps one Animated.Value per mounted grid (react-native-web has no useAnimatedValue).
  const [scrollX] = useState(() => new Animated.Value(0));
  // Clamped so the iOS bounce past the left edge doesn't pull the frozen columns off screen.
  const stickyX = scrollX.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolateLeft: "clamp" });
  return (
    <Animated.ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.tableScroll}
      contentContainerStyle={styles.tableContent}
      scrollEventThrottle={16}
      onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: Platform.OS !== "web" })}
    >
      {children(stickyX)}
    </Animated.ScrollView>
  );
}

function siteLabel(site?: SurveySite) {
  return site ? site.name + " · Plot " + site.plotNumber : "Site not recorded";
}

const styles = StyleSheet.create({
  mobileEntries: { gap: 8 },
  mobileEntry: { borderWidth: 1, borderRadius: 8 },
  entryBody: { padding: 14, gap: 8 },
  entryDetails: { paddingHorizontal: 14, paddingBottom: 14, gap: 4 },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  content: { flexGrow: 1, alignSelf: "center", width: "100%", maxWidth: 1120, padding: 16, gap: 16, paddingBottom: 32 },
  primaryAction: { width: "100%", maxWidth: 320, alignSelf: "center" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0, 0, 0, 0.5)", justifyContent: "center", alignItems: "center", padding: 24 },
  modal: { width: "100%", maxWidth: 360, borderRadius: 16, padding: 20, gap: 12 },
  modalCancel: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  folderRow: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderRadius: 8, paddingLeft: 12 },
  folderText: { flex: 1, paddingVertical: 8 },
  folderChange: { minHeight: 44, minWidth: 64, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  heading: { gap: 2 },
  calculations: { gap: 10, paddingTop: 8 },
  sectionTitle: { fontSize: 18, fontWeight: "700" },
  calculation: { gap: 6, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  calculationTitle: { fontSize: 14, fontWeight: "600" },
  calculationResult: { fontSize: 13, lineHeight: 18 },
  projectName: { fontSize: 22, fontWeight: "700" },
  // ScrollView grows to fill its parent by default; stop that so the table is only as tall as its rows.
  tableScroll: { flexGrow: 0 },
  // ...but let the table stretch sideways to fill wide screens.
  tableContent: { flexGrow: 1 },
  table: { flexGrow: 1, borderWidth: 1, borderRadius: 8, overflow: "hidden" },
  row: { flexDirection: "row", minHeight: 48, borderBottomWidth: StyleSheet.hairlineWidth },
  cell: { paddingHorizontal: 10, paddingVertical: 14, fontSize: 14 },
  speciesCell: { flex: 1, minWidth: 160 },
  speciesCompact: { width: 128 },
  // Shows where the frozen columns end.
  frozenEdge: { borderRightWidth: StyleSheet.hairlineWidth },
  header: { fontSize: 13, fontWeight: "700" },
  numericCell: { textAlign: "right" },
  calculated: { fontWeight: "700" },
  note: { fontSize: 14, lineHeight: 20 },
  emptyScreen: { flex: 1, padding: 16, justifyContent: "center" },
  empty: { width: "100%", maxWidth: 520, alignSelf: "center", alignItems: "center", gap: 12 },
  emptyTitle: { fontSize: 24, fontWeight: "700" },
  emptyNote: { textAlign: "center" },
  undoToast: {
    position: "absolute",
    bottom: 16,
    left: 16,
    right: 16,
    maxWidth: 600,
    alignSelf: "center",
    borderWidth: 1,
    borderRadius: 12,
    overflow: "hidden",
    elevation: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
  undoToastContent: {
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  undoToastText: {
    flex: 1,
    gap: 4,
  },
  undoToastTitle: {
    fontSize: 15,
    fontWeight: "600",
  },
  undoButton: {
    minHeight: 44,
    minWidth: 64,
    justifyContent: "center",
    alignItems: "center",
  },
  undoButtonText: {
    fontSize: 14,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  undoProgressBackground: {
    height: 3,
    backgroundColor: "rgba(128,128,128,0.2)",
  },
  undoProgress: {
    height: 3,
  },
});