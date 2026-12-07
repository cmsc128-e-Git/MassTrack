import { useLocalSearchParams, useRouter } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { type ComponentRef, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Button } from "@/components/Button";
import { SettingsButton } from "@/components/SettingsButton";
import { calculateEntryResults, calculateGroupResults } from "@/dependencies/formulas/recompute";
import { parseMeasure } from "@/projects/measurements";
import { get_formula } from "@/dependencies/formulas/registry";
import { get_species_info, speciesLabel, useSpeciesCatalog } from "@/dependencies/species/species";
import { SpeciesName } from "@/components/SpeciesName";
import { loadInputDraft, saveInputDraft, type InputDraft, type StepIndex } from "@/projects/inputDraft";
import { createUuid, type Calculation, type Entry, type ProjectDocument } from "@/projects/model";
import { loadActiveProjectId, loadProject, renameProject, setActiveProjectId, updateProject } from "@/projects/storage";
import { useColors } from "@/theme";

const icon = (ios: string, android: string) => ({ ios, android, web: android }) as SymbolViewProps["name"];
const STEPS = ["Site", "Species", "Equations", "Compute", "Review"] as const;
const STEP_TITLES = ["Site details", "Species and measurements", "Equations", "Compute", "Review analysis"];
const STEP_HELPERS = [
  "* Required · Identify where the field measurements were collected.",
  "* Required · Select a tree species and enter measurements for each individual.",
  "* Required · Choose the equations for these measurements.",
  "Check the selected equation and calculated result before continuing.",
  "Tap an input to edit it before saving.",
];
const BASAL_AREA_FORMULA = get_formula("basal_area");
const FORMULAS = ["basal_area", "average", "add"].map((name) => get_formula(name)).filter(
  (formula) => formula !== undefined,
);
const MAX_INDIVIDUALS = 100;
const SAMPLING_METHODS = ["Quadrat", "Transect", "Point sampling"];
const UNITS = ["cm", "m"];

type Issue = { field: string; message: string };
type IndividualMeasurement = NonNullable<InputDraft["individuals"]>[number];
type DropdownProps = { label: string; value: string; options: string[]; onChange: (value: string) => void; compact?: boolean; issue?: Issue; speciesOptions?: boolean; focus?: boolean };

function Dropdown({ label, value, options, onChange, compact = false, issue, speciesOptions, focus }: DropdownProps) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const trigger = useRef<ComponentRef<typeof View>>(null);
  const display = (speciesOptions ? speciesLabel(value) : value.replace("_", " ")) || `Select ${label.toLowerCase()}`;
  useEffect(() => { if (issue || focus) trigger.current?.focus(); }, [issue, focus]);

  return (
    <View style={compact ? styles.compactDropdown : undefined}>
      <Pressable
        accessibilityRole="button"
        ref={trigger}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel={`${label}: ${display}`}
        accessibilityHint={issue?.message}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((current) => !current)}
        style={({ pressed }) => [styles.dropdown, compact && styles.dropdownCompact, { backgroundColor: c.surface, borderColor: issue ? c.error : focused || open ? c.accent : c.inputBorder, borderWidth: focused || open ? 2 : 1, opacity: pressed ? 0.75 : 1 }]}
      >
        {speciesOptions && value ? <SpeciesName id={value} numberOfLines={1} style={[styles.dropdownText, { color: c.text }]} /> :
          <Text numberOfLines={1} style={[styles.dropdownText, { color: c.text }]}>{display}</Text>}
        <SymbolView name={icon(open ? "chevron.up" : "chevron.down", open ? "keyboard_arrow_up" : "keyboard_arrow_down")} tintColor={c.muted} size={18} />
      </Pressable>
      {issue && <Text role="alert" style={{ color: c.error }}>{issue.message}</Text>}
      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.dropdownOverlay}>
          <Pressable
            onPress={() => setOpen(false)}
            accessible={false}
            style={StyleSheet.absoluteFill}
          />
          <View accessibilityViewIsModal style={[styles.dropdownModal, { backgroundColor: c.surface, borderColor: c.border }]}>
            <View style={styles.dropdownModalHeader}>
              <Text style={[styles.dropdownModalTitle, { color: c.text }]}>{label}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Close ${label} options`}
                onPress={() => setOpen(false)}
                style={styles.dropdownClose}
              >
                <Text style={[styles.dropdownCloseText, { color: c.accent }]}>Close</Text>
              </Pressable>
            </View>
            <ScrollView style={styles.dropdownOptions} keyboardShouldPersistTaps="handled">
              {options.map((option) => (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityLabel={speciesOptions ? speciesLabel(option) : option.replace("_", " ")}
                  accessibilityState={{ selected: option === value }}
                  onPress={() => { onChange(option); setOpen(false); }}
                  style={({ pressed }) => [styles.menuItem, { backgroundColor: pressed ? c.bg : c.surface }]}
                >
                  {speciesOptions ? <SpeciesName id={option} style={[styles.menuText, { color: c.text }]} /> :
                    <Text style={[styles.menuText, { color: c.text }]}>{option.replace("_", " ")}</Text>}
                  {option === value && <SymbolView name={icon("checkmark", "check")} tintColor={c.accent} size={18} />}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  const c = useColors();
  return <View style={styles.fieldGroup}><Text style={[styles.label, { color: c.text }]}>{label}</Text>{children}</View>;
}

type TextFieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  numeric?: boolean;
  issue?: Issue;
  unitPicker?: ReactNode;
  focus?: boolean;
};

function TextField({ label, value, onChangeText, placeholder, numeric, issue, unitPicker, focus }: TextFieldProps) {
  const c = useColors();
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  useEffect(() => { if (issue || focus) ref.current?.focus(); }, [issue, focus]);
  return (
    <Field label={label}>
      <View style={styles.inputRow}>
        <TextInput
          ref={ref}
          accessibilityLabel={label.replace(" *", "")}
          accessibilityHint={issue?.message}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardType={numeric ? "decimal-pad" : "default"}
          placeholder={placeholder}
          placeholderTextColor={c.inactive}
          style={[styles.numberInput, { backgroundColor: c.surface, color: c.text,
            borderColor: issue ? c.error : focused ? c.accent : c.inputBorder, borderWidth: focused ? 2 : 1 }]}
        />
        {unitPicker}
      </View>
      {issue && <Text role="alert" style={{ color: c.error }}>{issue.message}</Text>}
    </Field>
  );
}

function SummaryRow({ label, value, speciesName = false, onEdit }: {
  label: string;
  value: string;
  speciesName?: boolean;
  onEdit?: () => void;
}) {
  const c = useColors();
  const valueStyle = [styles.summaryValue, { color: c.text }];
  const content = (
    <>
      <Text style={[styles.summaryLabel, { color: c.muted }]}>{label}</Text>
      {speciesName ? <SpeciesName id={value} style={valueStyle} /> : <Text style={valueStyle}>{value}</Text>}
    </>
  );
  if (!onEdit) return <View style={styles.summaryRow}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Edit ${label}: ${speciesName ? speciesLabel(value) : value}`}
      onPress={onEdit}
      style={({ pressed }) => [styles.summaryRow, styles.editSummary, { borderColor: c.border, backgroundColor: pressed ? c.bg : c.surface }]}
    >
      {content}
      <SymbolView name={icon("pencil", "edit")} tintColor={c.accent} size={16} />
    </Pressable>
  );
}

export default function Input() {
  const { projectId } = useLocalSearchParams<{ projectId?: string }>();
  // Tapping the Input tab or "Open in calculator" has no projectId, so fall back to the last opened project.
  const activeProjectId = typeof projectId === "string" ? projectId : loadActiveProjectId() || null;

  useEffect(() => {
    if (activeProjectId) setActiveProjectId(activeProjectId);
  }, [activeProjectId]);

  return <GuidedInput key={activeProjectId ?? "no-project"} activeProjectId={activeProjectId} />;
}

type FormDraft = InputDraft & {
  individuals: IndividualMeasurement[];
  equations: string[];
  batchId: string;
  step: StepIndex;
};

function nextBatch(draft: FormDraft): FormDraft {
  return { ...draft, step: 1, batchId: createUuid(), individuals: draft.individuals.map(emptyIndividual) };
}

function restoreDraft(project: ProjectDocument): FormDraft {
  const saved = loadInputDraft(project.project.project_id);
  const diameter = saved?.measurements.find((item) => item.label === "Diameter at breast height");
  const height = saved?.measurements.find((item) => item.label === "Tree height");
  const species = saved && get_species_info(saved.species) ? saved.species : "";
  const candidates = saved?.equations ?? project.project.data_block.organisms.equations;
  const equations = Array.from(new Set(candidates
    .map((name) => name === BASAL_AREA_FORMULA?.expression ? "basal_area" : name)
    .filter((name) => get_formula(name) !== undefined)));
  const draft: FormDraft = {
    site: saved?.site ?? { name: "", location: "", plotNumber: "", samplingMethod: SAMPLING_METHODS[0] },
    species,
    individualCount: saved?.individualCount ?? "1",
    individuals: saved?.individuals ?? [{
      dbh: diameter?.value ?? "", dbhUnit: diameter?.unit ?? "cm",
      height: height?.value ?? "", heightUnit: height?.unit ?? "m",
    }],
    equations: equations.length ? equations : ["basal_area"],
    measurements: saved?.measurements ?? [],
    step: !species && (saved?.step ?? 0) > 1 ? 1 : saved?.step ?? 0,
    batchId: saved?.batchId ?? createUuid(),
  };
  // A project write can finish just before the app closes and clears its draft.
  return project.project.data_block.calculations?.some((item) => item.calculation_id === draft.batchId)
    ? nextBatch(draft) : draft;
}

function GuidedInput({ activeProjectId }: { activeProjectId: string | null }) {
  const c = useColors();
  const router = useRouter();
  const project = activeProjectId ? loadProject(activeProjectId) : null;
  if (!project) {
    return (
      <View style={[styles.emptyInput, { backgroundColor: c.bg }]}>
        <Text style={[styles.emptyInputText, { color: c.muted }]}>Select a project or create a new one.</Text>
        <Button title="Go to projects" onPress={() => router.navigate("/")} />
      </View>
    );
  }
  return <ProjectInput project={project} />;
}

function ProjectInput({ project }: { project: ProjectDocument }) {
  const c = useColors();
  const router = useRouter();
  const activeProjectId = project.project.project_id;
  const [draft, setDraft] = useState(() => restoreDraft(project));
  const projectNameInput = useRef<ComponentRef<typeof TextInput>>(null);
  const [projectName, setProjectName] = useState(project.project.name);
  const [issue, setIssue] = useState<Issue>();
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  const [savedCount, setSavedCount] = useState(0);
  const [storageError, setStorageError] = useState("");
  const [draftSaved, setDraftSaved] = useState(() => loadInputDraft(activeProjectId) !== null);
  const [reviewField, setReviewField] = useState<string>();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const { site, species, individualCount, individuals, equations, step: currentStep } = draft;
  const count = Number(individualCount);
  const visibleIndividuals = useMemo(() => {
    if (!Number.isInteger(count) || count < 1 || count > MAX_INDIVIDUALS) return individuals;
    return Array.from({ length: count }, (_, i) => individuals[i] ?? emptyIndividual());
  }, [count, individuals]);
  const rowResults = useMemo(() => visibleIndividuals.map(calculateIndividualResults), [visibleIndividuals]);
  const basalAreas = rowResults.map((row) => row.basal_area ?? null);
  const equationResults = useMemo(() => calculateGroupResults(equations, rowResults), [equations, rowResults]);

  function writeDraft(next: FormDraft) {
    setDraft(next);
    const first = next.individuals[0] ?? emptyIndividual();
    try {
      saveInputDraft(activeProjectId, { ...next, measurements: [
        { label: "Diameter at breast height", value: first.dbh, unit: first.dbhUnit },
        { label: "Tree height", value: first.height || null, unit: first.heightUnit },
      ] });
      setStorageError("");
      setDraftSaved(true);
      return true;
    } catch {
      setDraftSaved(false);
      setStorageError("Draft could not be saved on this device. Retry before leaving.");
      return false;
    }
  }

  useEffect(() => { if (!reviewField) scroll.current?.scrollTo({ y: 0, animated: false }); }, [currentStep, reviewField]);

  function change(update: Partial<FormDraft>) {
    writeDraft({ ...draft, ...update });
    setIssue(undefined);
    setSavedCount(0);
    setConfirmRemoval(false);
  }

  function validate(): Issue | undefined {
    if (currentStep === 0) {
      if (!site.name.trim()) return { field: "name", message: "Enter the site name." };
      if (!site.location.trim()) return { field: "location", message: "Enter the location." };
      if (!site.plotNumber.trim()) return { field: "plotNumber", message: "Enter the plot number." };
    }
    if (currentStep === 1) {
      if (!species) return { field: "species", message: "Select a tree species." };
      if (!isPositiveInteger(individualCount) || Number(individualCount) > MAX_INDIVIDUALS)
        return { field: "count", message: "Enter a whole number from 1 to 100." };
    }
    if (currentStep >= 1) {
      for (const [i, row] of visibleIndividuals.entries()) {
        if (basalAreas[i] === null)
          return { field: "dbh-" + i, message: `Individual ${i + 1} needs a positive diameter within the calculation range.` };
        if (row.height.trim() && (!isPositiveNumber(row.height) || !Number.isFinite(toMetres(row.height, row.heightUnit))))
          return { field: "height-" + i, message: `Enter a positive height for individual ${i + 1}, or leave it empty.` };
      }
      if (equations.some((name) => equationResults[name] === undefined))
        return { field: "summary", message: "The combined measurements exceed the calculation range." };
    }
  }

  // A blank name puts back the last saved one instead of saving an empty project name.
  function saveProjectName() {
    if (!activeProjectId) return;
    if (!projectName.trim()) return setProjectName(loadProject(activeProjectId)?.project.name ?? "");
    renameProject(activeProjectId, projectName);
  }

  function saveEntry() {
    const timestamp = new Date().toISOString();
    const entries: Entry[] = visibleIndividuals.map((individual) => {
      return {
        entry_id: createUuid(),
        species,
        dbh_cm: toCentimetres(individual.dbh, individual.dbhUnit),
        height_m: individual.height.trim() ? toMetres(individual.height, individual.heightUnit) : null,
        date_created: timestamp,
      };
    });
    const calculation: Calculation = {
      calculation_id: draft.batchId,
      site: { name: site.name.trim(), location: site.location.trim(), plotNumber: site.plotNumber.trim(), samplingMethod: site.samplingMethod },
      species,
      entry_ids: entries.map((entry) => entry.entry_id),
      equations,
      results: equationResults,
      date_created: timestamp,
    };
    try {
      const saved = updateProject(activeProjectId, (current) => {
        const data = current.data_block;
        if (data.calculations?.some((batch) => batch.calculation_id === draft.batchId)) return current;
        return {
          ...current,
          data_block: {
            ...data,
            organisms: { ...data.organisms, species: Array.from(new Set([...data.entries.map((entry) => entry.species), species])), equations },
            entries: [...data.entries, ...entries],
            calculations: [...(data.calculations ?? []), calculation],
          },
        };
      });
      if (!saved) throw new Error("Project missing");
      writeDraft(nextBatch(draft));
      setSavedCount(entries.length);
      setIssue(undefined);
    } catch {
      setIssue({ field: "summary", message: "Could not save this calculation. Your measurements are still here. Try again." });
    }
  }

  const removedRows = individuals.flatMap((row, i) =>
    i >= count && (row.dbh.trim() || row.height.trim()) ? [i + 1] : []);

  function editReview(step: StepIndex, field: string) {
    setReviewField(field);
    change({ step });
  }

  function saveAndExit() {
    if (!writeDraft(draft)) return;
    router.navigate("/");
  }

  function goNext() {
    const invalid = validate();
    if (invalid) return setIssue(invalid);
    if (currentStep === 4) return saveEntry();
    const nextStep = reviewField ? 4 : (currentStep + 1) as StepIndex;
    if (currentStep === 1) {
      if (removedRows.length && !confirmRemoval) return setConfirmRemoval(true);
      change({ step: nextStep, individuals: Array.from({ length: count }, (_, i) => visibleIndividuals[i] ?? emptyIndividual()) });
    } else {
      change({ step: nextStep });
    }
    setReviewField(undefined);
  }

  function goBack() {
    setReviewField(undefined);
    if (currentStep > 0) change({ step: (currentStep - 1) as StepIndex });
  }

  function renderStep() {
    switch (currentStep) {
      case 0:
        return <SiteStep site={site} onChange={(key, value) => change({ site: { ...site, [key]: value } })} issue={issue} focus={reviewField} />;
      case 1:
        return <SpeciesStep projectId={activeProjectId} species={species} setSpecies={(value) => change({ species: value })}
          individualCount={individualCount} setIndividualCount={(value) => change({ individualCount: value })}
          issue={issue} focus={reviewField} individuals={visibleIndividuals}
          onIndividualChange={(index, field, value) => {
            const next = [...visibleIndividuals, ...individuals.slice(visibleIndividuals.length)];
            next[index] = { ...next[index], [field]: value };
            change({ individuals: next });
          }}
          onAddIndividual={() => change({ individualCount: String(visibleIndividuals.length + 1) })} />;
      case 2:
        return <MeasureStep
          equations={equations}
          setEquations={(values) => change({ equations: values })}
          onAddEquation={() => {
            const next = FORMULAS.find((formula) => !equations.includes(formula.name));
            if (next) change({ equations: [...equations, next.name] });
          }}
        />;
      case 3:
        return <ComputeStep species={species} individuals={visibleIndividuals} equations={equations} basalAreas={basalAreas} results={equationResults} />;
      case 4:
        return <ReviewStep draft={draft} individuals={visibleIndividuals} basalAreas={basalAreas} equations={equations} results={equationResults} onEdit={editReview} />;
    }
  }

  const backLabel = currentStep === 0 ? "Back" : `Back: ${STEPS[currentStep - 1]}`;
  const nextLabel = confirmRemoval ? "Discard rows and continue" : currentStep === 4 ? "Save calculation" : reviewField ? "Return to review" : `Next: ${STEPS[currentStep + 1]}`;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={[styles.screen, { backgroundColor: c.bg }]}>
      <Tabs.Screen options={{
        headerLeft: () => (
          <Pressable accessibilityRole="button" accessibilityLabel="Previous step" onPress={goBack}
            disabled={currentStep === 0} style={styles.headerBack}>
            <SymbolView name={icon("chevron.left", "chevron_left")} tintColor={currentStep === 0 ? c.inactive : c.text} size={22} />
          </Pressable>
        ),
        headerRight: () => (
          <View style={styles.headerActions}>
            <Pressable accessibilityRole="button" onPress={saveAndExit} style={styles.saveExit}>
              <Text style={[styles.actionText, { color: c.accent }]}>Save &amp; exit</Text>
            </Pressable>
            <SettingsButton />
          </View>
        ),
      }} />
      <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* Rename right after creating a project, without going back to Projects. */}
        <View style={[styles.projectContext, { borderColor: c.border }]}>
          <TextInput
            ref={projectNameInput}
            accessibilityLabel="Project name"
            value={projectName}
            onChangeText={setProjectName}
            onBlur={saveProjectName}
            selectTextOnFocus
            returnKeyType="done"
            placeholder="Project name"
            placeholderTextColor={c.inactive}
            style={[styles.projectName, { color: c.text }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit project name"
            onPress={() => projectNameInput.current?.focus()}
            style={styles.renameProjectButton}
          >
            <SymbolView name={icon("pencil", "edit")} tintColor={c.muted} size={18} />
          </Pressable>
        </View>

        <View style={styles.steps} accessibilityLabel={`Step ${currentStep + 1} of ${STEPS.length}: ${STEP_TITLES[currentStep]}`}>
          {STEPS.map((step, index) => {
            const active = index === currentStep;
            const complete = index < currentStep;
            return <View key={step} style={styles.stepItem}><Text style={[styles.stepLabel, { color: active ? c.text : c.muted, fontWeight: active ? "700" : "500" }]}>{step}</Text><View style={[styles.stepLine, { backgroundColor: active || complete ? c.accent : c.border }, active && styles.activeLine]} /></View>;
          })}
        </View>

        <View style={styles.headingBlock}>
          <Text style={[styles.heading, { color: c.text }]}>{STEP_TITLES[currentStep]}</Text>
          <Text style={[styles.helper, { color: c.muted }]}>{STEP_HELPERS[currentStep]}</Text>
        </View>

        {savedCount > 0 && <View style={[styles.note, { backgroundColor: c.surface, borderColor: c.accent }]}>
          <Text accessibilityLiveRegion="polite" style={[styles.cardTitle, { color: c.text }]}>
            {savedCount} {savedCount === 1 ? "individual" : "individuals"} saved
          </Text>
          <Button title="View sheet" variant="secondary" onPress={() => router.navigate("/sheet")} />
        </View>}
        {renderStep()}
      </ScrollView>

      {/* Sibling of the ScrollView, so it stays pinned while the step scrolls. */}
      <View style={[styles.footer, { backgroundColor: c.bg, borderColor: c.border }]}>
        {storageError ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Retry saving draft" onPress={() => writeDraft(draft)} style={styles.saveExit}>
            <Text role="alert" style={[styles.footerMessage, { color: c.error }]}>{storageError} Retry</Text>
          </Pressable>
        ) : draftSaved && savedCount === 0 && (
          <Text accessibilityLiveRegion="polite" style={[styles.footerMessage, { color: c.accent }]}>Draft saved on this device</Text>
        )}
        {issue?.field === "summary" && <Text role="alert" style={[styles.footerMessage, { color: c.error }]}>{issue.message}</Text>}
        {confirmRemoval && <Text role="alert" style={[styles.footerMessage, { color: c.text }]}>
          Continuing will discard measurements for individuals {removedRows.join(", ")}. Increase the count to keep them.
        </Text>}
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: currentStep === 0 }} disabled={currentStep === 0} onPress={goBack} style={({ pressed }) => [styles.actionButton, { backgroundColor: c.surface, borderColor: c.border, opacity: currentStep === 0 ? 0.45 : pressed ? 0.75 : 1 }]}>
            <Text style={[styles.actionText, { color: c.text }]}>{backLabel}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={goNext} style={({ pressed }) => [styles.actionButton, styles.nextButton, { backgroundColor: c.accent, borderColor: c.accent, opacity: pressed ? 0.75 : 1 }]}>
            <Text style={[styles.actionText, { color: c.onAccent }]}>{nextLabel}</Text>
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

type SiteStepProps = {
  focus?: string;
  site: InputDraft["site"];
  onChange: (key: keyof InputDraft["site"], value: string) => void;
  issue?: Issue;
};

function SiteStep({ site, onChange, issue, focus }: SiteStepProps) {
  return (
    <View style={styles.stepContent}>
      <TextField label="Site name *" value={site.name} onChangeText={(v) => onChange("name", v)} placeholder="e.g. UP Arboretum" focus={focus === "name"} issue={issue?.field === "name" ? issue : undefined} />
      <TextField label="Location *" value={site.location} onChangeText={(v) => onChange("location", v)} placeholder="Municipality, province" focus={focus === "location"} issue={issue?.field === "location" ? issue : undefined} />
      <TextField label="Plot number *" value={site.plotNumber} onChangeText={(v) => onChange("plotNumber", v)} placeholder="e.g. Plot 01" focus={focus === "plotNumber"} issue={issue?.field === "plotNumber" ? issue : undefined} />
      <Field label="Sampling method *"><Dropdown label="Sampling method" focus={focus === "samplingMethod"} value={site.samplingMethod} options={SAMPLING_METHODS} onChange={(v) => onChange("samplingMethod", v)} /></Field>
    </View>
  );
}

type SpeciesStepProps = {
  projectId: string;
  focus?: string;
  issue?: Issue;
  species: string;
  setSpecies: (v: string) => void;
  individualCount: string;
  setIndividualCount: (v: string) => void;
  individuals: IndividualMeasurement[];
  onIndividualChange: (index: number, field: keyof IndividualMeasurement, value: string) => void;
  onAddIndividual: () => void;
};

function SpeciesStep(props: SpeciesStepProps) {
  const c = useColors();
  const [individualsOpen, setIndividualsOpen] = useState(true);
  const species = useSpeciesCatalog();
  const router = useRouter();
  return (
    <View style={styles.stepContent}>
      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Field label="Species *">
          <Dropdown label="Species" value={props.species} issue={props.issue?.field === "species" ? props.issue : undefined} options={species.map((item) => item.species_name)} onChange={props.setSpecies} speciesOptions focus={props.focus === "species"} />
        </Field>
        <Button variant="secondary" title="Add species" onPress={() => router.push({
          pathname: "/species/[id]", params: { id: "new", fromProject: props.projectId },
        })} />
        <TextField
          focus={props.focus === "count"}
          label={`Number of individuals (1–${MAX_INDIVIDUALS}) *`}
          issue={props.issue?.field === "count" ? props.issue : undefined} value={props.individualCount}
          onChangeText={props.setIndividualCount}
          placeholder="1"
          numeric
        />
        <View style={[styles.divider, { backgroundColor: c.border }]} />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: individualsOpen }}
          accessibilityLabel={`${individualsOpen ? "Collapse" : "Expand"} individuals`}
          onPress={() => setIndividualsOpen((open) => !open)}
          style={styles.accordionHeader}
        >
          <Text style={[styles.cardTitle, { color: c.text }]}>Individuals</Text>
          <Text style={[styles.formula, { color: c.muted }]}>{props.individuals.length} {props.individuals.length === 1 ? "entry" : "entries"}</Text>
          <SymbolView
            name={icon(individualsOpen ? "chevron.up" : "chevron.down", individualsOpen ? "expand_less" : "expand_more")}
            tintColor={c.muted}
            size={20}
          />
        </Pressable>

        {(individualsOpen || props.issue?.field.startsWith("dbh-") || props.issue?.field.startsWith("height-")) && (
          <ScrollView
            style={styles.individualScroll}
            contentContainerStyle={styles.individualList}
            nestedScrollEnabled
            showsVerticalScrollIndicator
            keyboardShouldPersistTaps="handled"
          >
            {props.individuals.map((individual, index) => (
              <View key={`individual-${index}`} style={[styles.individualCard, { backgroundColor: c.bg, borderColor: c.border }]}>
                <View style={styles.cardHeading}>
                  <View style={[styles.equationBadge, { backgroundColor: c.surface, borderColor: c.border }]}>
                    <Text style={[styles.badgeText, { color: c.muted }]}>{index + 1}</Text>
                  </View>
                  <View style={styles.cardTitleBlock}>
                    <Text style={[styles.cardTitle, { color: c.text }]}>Individual {index + 1}</Text>
                  </View>
                </View>
                <MeasurementField
                  focus={props.focus === `dbh-${index}`}
                  label={`Diameter at breast height (D) · individual ${index + 1} *`}
                  issue={props.issue?.field === "dbh-" + index ? props.issue : undefined}
                  value={individual.dbh}
                  onChange={(value) => props.onIndividualChange(index, "dbh", value)}
                  unit={individual.dbhUnit}
                  onUnitChange={(value) => props.onIndividualChange(index, "dbhUnit", value)}
                />
                <MeasurementField
                  focus={props.focus === `height-${index}`}
                  label={`Tree height (H) · individual ${index + 1}`}
                  issue={props.issue?.field === "height-" + index ? props.issue : undefined}
                  value={individual.height}
                  onChange={(value) => props.onIndividualChange(index, "height", value)}
                  unit={individual.heightUnit}
                  onUnitChange={(value) => props.onIndividualChange(index, "heightUnit", value)}
                />
                <Text style={[styles.noteText, { color: c.muted }]}>D is measured 1.3 m above ground.</Text>
              </View>
            ))}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: props.individuals.length >= MAX_INDIVIDUALS }}
              disabled={props.individuals.length >= MAX_INDIVIDUALS}
              onPress={props.onAddIndividual}
              style={({ pressed }) => [
                styles.addIndividual,
                { borderColor: c.border, backgroundColor: c.surface, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Text style={[styles.actionText, { color: c.text }]}>+ Add Individual</Text>
            </Pressable>
          </ScrollView>
        )}
      </View>
    </View>
  );
}

type MeasureStepProps = {
  equations: string[];
  setEquations: (equations: string[]) => void;
  onAddEquation: () => void;
};
function MeasureStep(props: MeasureStepProps) {
  const c = useColors();
  const selected = props.equations;
  const unusedFormula = FORMULAS.some((formula) => !selected.includes(formula.name));
  return (
    <View style={styles.stepContent}>
      <View style={styles.stepContent}>
        {selected.map((name, index) => {
          const formula = get_formula(name);
          if (!formula) return null;
          const options = FORMULAS.filter((option) => option.name === name || !selected.includes(option.name)).map((option) => option.name);
          return (
            <View key={`equation-${index}`} style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
              <View style={styles.cardHeading}>
                <View style={[styles.equationBadge, { backgroundColor: c.bg, borderColor: c.border }]}><Text style={[styles.badgeText, { color: c.muted }]}>{`Eq.${index + 1}`}</Text></View>
                <View style={styles.cardTitleBlock}><Text style={[styles.cardTitle, { color: c.text }]}>{formula.name.replace("_", " ")}</Text><Text style={[styles.formula, { color: c.muted }]}>{formula.expression ?? formula.description}</Text></View>
                {selected.length > 1 && <Pressable accessibilityRole="button" style={styles.removeButton} accessibilityLabel={`Remove equation ${index + 1}`} onPress={() => props.setEquations(selected.filter((_, item) => item !== index))}><Text style={[styles.removeText, { color: c.muted }]}>Remove</Text></Pressable>}
              </View>
              <Dropdown
                label={`Equation ${index + 1}`}
                value={name}
                options={options}
                onChange={(nextName) => props.setEquations(selected.map((equation, item) => item === index ? nextName : equation))}
              />
            </View>
          );
        })}
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: !unusedFormula }} disabled={!unusedFormula} onPress={props.onAddEquation} style={({ pressed }) => [styles.addEquation, { borderColor: unusedFormula ? c.accent : c.border, backgroundColor: unusedFormula ? c.accent : c.surface, opacity: unusedFormula ? (pressed ? 0.8 : 1) : 0.5 }]}>
          <Text style={[styles.actionText, { color: unusedFormula ? c.onAccent : c.inactive }]}>+ Add Equation</Text>
        </Pressable>

      </View>
    </View>
  );
}

function MeasurementField({ label, value, onChange, unit, onUnitChange, issue, focus }: {
  label: string; value: string; onChange: (v: string) => void;
  unit: string; onUnitChange: (v: string) => void; issue?: Issue; focus?: boolean;
}) {
  return <TextField focus={focus} label={label} value={value} onChangeText={onChange} numeric placeholder="0.0" issue={issue}
    unitPicker={<Dropdown label={label.replace(" *", "") + " unit"} value={unit} options={UNITS} onChange={onUnitChange} compact />} />;
}

function ComputeStep({ species, individuals, equations, basalAreas, results }: { species: string; individuals: IndividualMeasurement[]; equations: string[]; basalAreas: (number | null)[]; results: Record<string, number[]> }) {
  const c = useColors();
  return (
    <View style={styles.stepContent}>
      <SummaryRow label="Species" value={species} speciesName />
      {equations.map((name, index) => {
        const formula = get_formula(name);
        const values = results[name] ?? [];
        return (
          <View key={name} style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
            <View style={styles.cardHeading}><View style={[styles.equationBadge, { backgroundColor: c.bg, borderColor: c.border }]}><Text style={[styles.badgeText, { color: c.muted }]}>{`Eq.${index + 1}`}</Text></View><View style={styles.cardTitleBlock}><Text style={[styles.cardTitle, { color: c.text }]}>{formula?.name.replace("_", " ") ?? name}</Text><Text style={[styles.formula, { color: c.muted }]}>{formula?.expression ?? formula?.description}</Text></View></View>
            <View style={[styles.divider, { backgroundColor: c.border }]} />
            {name === "basal_area"
              ? basalAreas.map((area, individualIndex) => <SummaryRow key={individualIndex} label={`Individual ${individualIndex + 1} · D ${+toCentimetres(individuals[individualIndex].dbh, individuals[individualIndex].dbhUnit).toFixed(2)} cm`} value={area === null ? "—" : `${area.toFixed(2)} cm²`} />)
              : <View style={[styles.result, { backgroundColor: c.bg, borderColor: c.border }]}><Text style={[styles.resultLabel, { color: c.muted }]}>{name === "average" ? "Average basal area" : "Total basal area"}</Text><Text style={[styles.resultValue, { color: c.text }]}>{values[0] === undefined ? "—" : `${values[0].toFixed(2)} cm²`}</Text></View>}
          </View>
        );
      })}
      <Text style={[styles.noteText, { color: c.muted }]}>Add and average use the basal area of every measured individual. DBH values entered in metres are converted to centimetres.</Text>
    </View>
  );
}

function ReviewStep({ draft, individuals, basalAreas, equations, results, onEdit }: {
  draft: InputDraft;
  individuals: IndividualMeasurement[];
  basalAreas: (number | null)[];
  equations: string[];
  results: Record<string, number[]>;
  onEdit: (step: StepIndex, field: string) => void;
}) {
  const c = useColors();
  return (
    <View style={styles.stepContent}>
      <ReviewCard title="Site">
        <SummaryRow label="Site name" value={draft.site.name} onEdit={() => onEdit(0, "name")} />
        <SummaryRow label="Location" value={draft.site.location} onEdit={() => onEdit(0, "location")} />
        <SummaryRow label="Plot" value={draft.site.plotNumber} onEdit={() => onEdit(0, "plotNumber")} />
        <SummaryRow label="Method" value={draft.site.samplingMethod} onEdit={() => onEdit(0, "samplingMethod")} />
      </ReviewCard>
      <ReviewCard title="Species and measurements">
        <SummaryRow label="Selected species" value={draft.species} speciesName onEdit={() => onEdit(1, "species")} />
        <SummaryRow label="Individuals" value={draft.individualCount} onEdit={() => onEdit(1, "count")} />
        {individuals.map((individual, index) => (
          <View key={index} style={styles.individualSummary}>
            <Text style={[styles.cardTitle, { color: c.text }]}>Individual {index + 1}</Text>
            <SummaryRow label="DBH" value={`${individual.dbh} ${individual.dbhUnit}`} onEdit={() => onEdit(1, "dbh-" + index)} />
            <SummaryRow label="Height" value={individual.height ? `${individual.height} ${individual.heightUnit}` : "Not entered"} onEdit={() => onEdit(1, "height-" + index)} />
            <SummaryRow label="Basal area" value={basalAreas[index] === null ? "—" : `${basalAreas[index]?.toFixed(2)} cm²`} />
          </View>
        ))}
      </ReviewCard>
      <ReviewCard title="Equations">
        {equations.map((name) => (
          <SummaryRow key={name} label={name === "basal_area" ? "Basal area" : name === "average" ? "Average basal area" : "Total basal area"}
            value={name === "basal_area" ? "Per individual" : `${results[name]?.[0]?.toFixed(2) ?? "—"} cm²`}
            onEdit={() => onEdit(2, name)} />
        ))}
      </ReviewCard>
    </View>
  );
}

function ReviewCard({ title, children }: { title: string; children: ReactNode }) {
  const c = useColors();
  return <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}><Text style={[styles.cardTitle, { color: c.text }]}>{title}</Text><View style={[styles.divider, { backgroundColor: c.border }]} />{children}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, alignSelf: "center", width: "100%", maxWidth: 920, padding: 16, paddingBottom: 32, gap: 18 },
  projectContext: { flexDirection: "row", alignItems: "center", gap: 8, borderBottomWidth: 1 },
  projectName: { flex: 1, minHeight: 48, fontSize: 18, fontWeight: "600" },
  renameProjectButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  emptyInput: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24 },
  emptyInputText: { fontSize: 16, textAlign: "center" },
  steps: { flexDirection: "row", gap: 6 },
  stepItem: { flex: 1, gap: 7 },
  stepLabel: { fontSize: 12, textAlign: "center" },
  stepLine: { height: 3, borderRadius: 2 },
  activeLine: { height: 4 },
  headingBlock: { gap: 6 },
  heading: { fontSize: 24, fontWeight: "700" },
  helper: { fontSize: 14, lineHeight: 20 },
  stepContent: { gap: 14 },
  fieldGroup: { gap: 7 },
  label: { fontSize: 14, fontWeight: "600" },
  readOnlyField: { minHeight: 48, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, flexDirection: "row", alignItems: "center" },
  compactDropdown: { width: 82 },
  dropdown: { minHeight: 48, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 8 },
  dropdownCompact: { paddingHorizontal: 10 },
  dropdownText: { flex: 1, fontSize: 14 },
  dropdownOverlay: { flex: 1, justifyContent: "center", alignItems: "center", padding: 20, backgroundColor: "rgba(0, 0, 0, 0.35)" },
  dropdownModal: { width: "100%", maxWidth: 420, maxHeight: "75%", borderWidth: 1, borderRadius: 8, padding: 8, gap: 4, overflow: "hidden" },
  dropdownModalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 12 },
  dropdownModalTitle: { flex: 1, fontSize: 16, fontWeight: "600", paddingTop: 10, paddingBottom: 6 },
  dropdownClose: { minWidth: 56, minHeight: 44, alignItems: "center", justifyContent: "center" },
  dropdownCloseText: { fontSize: 14, fontWeight: "600" },
  dropdownOptions: { flexGrow: 0, maxHeight: 480 },
  menuItem: { minHeight: 46, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  menuText: { flex: 1, fontSize: 14 },
  card: { borderWidth: 1, borderRadius: 8, padding: 14, gap: 14 },
  cardHeading: { flexDirection: "row", alignItems: "center", gap: 10 },
  equationBadge: { width: 42, height: 32, borderWidth: 1, borderRadius: 6, alignItems: "center", justifyContent: "center" },
  badgeText: { fontSize: 12, fontWeight: "600" },
  cardTitleBlock: { flex: 1, gap: 3 },
  cardTitle: { fontSize: 16, fontWeight: "700" },
  formula: { fontSize: 13, lineHeight: 18 },
  divider: { height: StyleSheet.hairlineWidth },
  inputRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  numberInput: { flex: 1, height: 48, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, fontSize: 16 },
  note: { borderWidth: 1, borderRadius: 8, padding: 12, gap: 6 },
  noteText: { fontSize: 13, lineHeight: 18 },
  addEquation: { minHeight: 48, borderWidth: 1, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  footerMessage: { paddingHorizontal: 16, paddingTop: 8, alignSelf: "center" },
  removeButton: { minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" },
  individualScroll: { maxHeight: 420 },
  individualList: { gap: 10, paddingBottom: 2 },
  accordionHeader: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10 },
  individualCard: { borderWidth: 1, borderRadius: 8, padding: 12, gap: 12 },
  addIndividual: { minHeight: 48, borderWidth: 1, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  removeText: { fontSize: 13, fontWeight: "600" },
  individualSummary: { gap: 8, paddingVertical: 8 },
  headerBack: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  headerActions: { flexDirection: "row", alignItems: "center" },
  saveExit: { minHeight: 48, justifyContent: "center", paddingHorizontal: 16 },
  editSummary: { minHeight: 48, alignItems: "center", borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 6 },
  summaryRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 16 },
  summaryLabel: { fontSize: 14, flex: 0.42 },
  summaryValue: { fontSize: 14, fontWeight: "600", textAlign: "right", flex: 0.58 },
  result: { borderWidth: 1, borderRadius: 8, padding: 14, gap: 5 },
  resultLabel: { fontSize: 13, fontWeight: "600" },
  resultValue: { fontSize: 22, fontWeight: "700" },
  footer: { borderTopWidth: StyleSheet.hairlineWidth },
  actions: { flexDirection: "row", gap: 10, alignSelf: "center", width: "100%", maxWidth: 920, paddingHorizontal: 16, paddingVertical: 12 },
  actionButton: { flex: 1, minHeight: 48, borderWidth: 1, borderRadius: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
  nextButton: { flex: 1.1 },
  actionText: { fontSize: 14, fontWeight: "600", textAlign: "center" },
});

// Plain decimals only ("12.5", "12,5", ".5"). Number() alone would also accept "0x10", "1e3", or "Infinity".
const toCentimetres = (value: string, unit: string) => (unit === "m" ? parseMeasure(value) * 100 : parseMeasure(value));
const toMetres = (value: string, unit: string) => (unit === "cm" ? parseMeasure(value) / 100 : parseMeasure(value));

function isPositiveNumber(value: string): boolean { return parseMeasure(value) > 0; }
function isPositiveInteger(value: string): boolean { const number = Number(value); return value.trim().length > 0 && Number.isInteger(number) && number > 0; }

function emptyIndividual(): IndividualMeasurement {
  return { dbh: "", height: "", dbhUnit: UNITS[0], heightUnit: UNITS[1] };
}

function calculateIndividualResults(individual: IndividualMeasurement): Record<string, number> {
  if (!isPositiveNumber(individual.dbh)) return {};
  return calculateEntryResults({
    dbh_cm: toCentimetres(individual.dbh, individual.dbhUnit),
    height_m: individual.height.trim() ? toMetres(individual.height, individual.heightUnit) : null,
  });
}
