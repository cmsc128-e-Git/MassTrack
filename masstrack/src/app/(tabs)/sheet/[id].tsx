
import { useLocalSearchParams, useRouter } from "expo-router";
import { type ComponentRef, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Button } from "@/components/Button";
import { SpeciesName } from "@/components/SpeciesName";
import { calculateEntryResults } from "@/dependencies/formulas/recompute";
import { parseMeasure } from "@/projects/measurements";
import type { Entry } from "@/projects/model";
import { entryResults } from "@/projects/recompute";
import {
  deleteEntry,
  loadProject,
  savePendingDeletedEntry,
  updateEntryMeasurements,
} from "@/projects/storage";
import { useColors } from "@/theme";

export default function EditTreeScreen() {
  const { id, projectId } = useLocalSearchParams<{
    id: string;
    projectId?: string;
  }>();
  const router = useRouter();
  const c = useColors();

  const project = projectId ? loadProject(projectId)?.project : undefined;
  const entries = project?.data_block.entries ?? [];
  const index = entries.findIndex((entry) => entry.entry_id === id);
  const entry = entries[index];

  const site = project?.data_block.calculations?.find(
    (batch) => batch.entry_ids.includes(id),
  )?.site;

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [issue, setIssue] = useState("");

  function close() {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: "/sheet", params: { projectId } });
  }

  function confirmDelete() {
    if (!projectId || !entry) return;

    try {
      const snapshot = deleteEntry(projectId, entry.entry_id);
      if (!snapshot) throw new Error("This project is no longer available.");

      savePendingDeletedEntry(projectId, snapshot);
      setShowDeleteModal(false);
      setIssue("");

      router.replace({
        pathname: "/sheet",
        params: { projectId },
      });
    } catch (error) {
      setIssue(
        error instanceof Error ? error.message : "Unable to delete this tree.",
      );
      setShowDeleteModal(false);
    }
  }

  const results = entry ? entryResults(entry) : {};
  const agb = results.agb ?? results.AGB;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={[styles.screen, { backgroundColor: c.bg }]}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <>
          <View style={styles.header}>
            <Text role="heading" style={[styles.title, { color: c.text }]}>
              {entry ? `Edit tree ${index + 1}` : "Tree unavailable"}
            </Text>

            <Button
              title={entry ? "Cancel" : "Back to sheet"}
              variant="secondary"
              onPress={close}
            />
          </View>

          {project && entry && (
            <>
              <View style={styles.field}>
                <SpeciesName
                  id={entry.species}
                  style={[styles.label, { color: c.text }]}
                />
                <Text style={[styles.body, { color: c.muted }]}>
                  Record {index + 1} of {entries.length}
                </Text>
                <Text style={[styles.body, { color: c.muted }]}>
                  {project.name}
                  {site ? ` · ${site.name} · Plot ${site.plotNumber}` : ""}
                </Text>
              </View>

              <EditMeasurements
                key={entry.entry_id}
                entry={entry}
                projectId={project.project_id}
                close={close}
                onDelete={() => setShowDeleteModal(true)}
              />
            </>
          )}
        </>

        {!!issue && (
          <Text role="alert" style={{ color: c.error }}>
            {issue}
          </Text>
        )}
      </ScrollView>

      <Modal
        visible={showDeleteModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDeleteModal(false)}
      >
        <View style={styles.overlay}>
          <View
            style={[
              styles.modal,
              { backgroundColor: c.surface, borderColor: c.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: c.text }]}>
              Delete tree {index + 1}?
            </Text>

            {entry && (
              <>
                <View style={styles.treeInfo}>
                  <SpeciesName
                    id={entry.species}
                    style={[styles.label, { color: c.text }]}
                  />

                  <Text style={[styles.body, { color: c.muted }]}>
                    DBH: {entry.dbh_cm.toFixed(2)} cm
                  </Text>

                  <Text style={[styles.body, { color: c.muted }]}>
                    AGB:{" "}
                    {agb !== undefined ? agb.toFixed(2) : "Unavailable"}
                  </Text>
                </View>

                <Text style={[styles.body, { color: c.muted }]}>
                  This tree will be removed from{" "}
                  <Text style={{ fontWeight: "700", color: c.text }}>
                    {project?.name}
                  </Text>{" "}
                  and excluded from the AGB total.
                </Text>

                <Text style={[styles.undoNote, { color: c.accent }]}>
                  You can undo this right after.
                </Text>
              </>
            )}

            <View style={styles.modalActions}>
              <View style={styles.modalButton}>
                <Button
                  title="Cancel"
                  variant="secondary"
                  onPress={() => setShowDeleteModal(false)}
                />
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Confirm delete tree"
                onPress={confirmDelete}
                style={[styles.deleteButton, styles.modalButton]}
              >
                <Text style={styles.deleteButtonText}>Delete tree</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

function EditMeasurements({
  entry,
  projectId,
  close,
  onDelete,
}: {
  entry: Entry;
  projectId: string;
  close: () => void;
  onDelete: () => void;
}) {
  const c = useColors();
  const [dbh, setDbh] = useState(String(entry.dbh_cm));
  const [height, setHeight] = useState(entry.height_m?.toString() ?? "");
  const [issue, setIssue] = useState<{
    field?: "dbh" | "height";
    message: string;
  }>();

  const dbhInput = useRef<ComponentRef<typeof TextInput>>(null);
  const heightInput = useRef<ComponentRef<typeof TextInput>>(null);

  const dbh_cm = parseMeasure(dbh);
  const height_m = height.trim() === "" ? null : parseMeasure(height);

  const updated =
    dbh_cm > 0
      ? calculateEntryResults({ dbh_cm, height_m }).basal_area
      : undefined;

  const original = entryResults(entry).basal_area;

  function save() {
    if (!(dbh_cm > 0) || updated === undefined) {
      setIssue({
        field: "dbh",
        message: "Enter a positive diameter within the calculation range.",
      });
      dbhInput.current?.focus();
      return;
    }

    if (
      height_m !== null &&
      (!Number.isFinite(height_m) || height_m <= 0)
    ) {
      setIssue({
        field: "height",
        message: "Enter a positive height or leave it empty.",
      });
      heightInput.current?.focus();
      return;
    }

    try {
      const saved = updateEntryMeasurements(projectId, entry.entry_id, {
        dbh_cm,
        height_m,
      });

      if (!saved) throw new Error("This project is no longer available.");

      close();
    } catch (error) {
      setIssue({
        message:
          error instanceof Error
            ? error.message
            : "Unable to save measurements.",
      });
    }
  }

  return (
    <>
      {(
        [
          {
            field: "dbh",
            label: "DBH (cm)",
            value: dbh,
            setValue: setDbh,
            ref: dbhInput,
          },
          {
            field: "height",
            label: "Height (m, optional)",
            value: height,
            setValue: setHeight,
            ref: heightInput,
          },
        ] as const
      ).map(({ field, label, value, setValue, ref }) => (
        <View key={field} style={styles.field}>
          <Text style={[styles.label, { color: c.text }]}>{label}</Text>

          <TextInput
            accessibilityLabel={label}
            ref={ref}
            keyboardType="decimal-pad"
            value={value}
            onChangeText={(next) => {
              setValue(next);
              setIssue(undefined);
            }}
            style={[
              styles.input,
              {
                backgroundColor: c.surface,
                color: c.text,
                borderColor:
                  issue?.field === field ? c.error : c.inputBorder,
              },
            ]}
          />

          {issue?.field === field && (
            <Text role="alert" style={{ color: c.error }}>
              {issue.message}
            </Text>
          )}
        </View>
      ))}

      <Text style={[styles.body, { color: c.muted }]}>
        Measure DBH at 1.3 m above ground.
      </Text>

      <View
        style={[
          styles.result,
          { backgroundColor: c.surface, borderColor: c.border },
        ]}
      >
        <Text style={[styles.label, { color: c.text }]}>Basal area</Text>

        <Text style={[styles.body, { color: c.muted }]}>
          Current:{" "}
          {original === undefined ? "Unavailable" : `${original.toFixed(2)} cm²`}
        </Text>

        {updated !== undefined && dbh_cm !== entry.dbh_cm && (
          <Text style={[styles.body, { color: c.accent }]}>
            After saving: {updated.toFixed(2)} cm²
          </Text>
        )}
      </View>

      {issue && !issue.field && (
        <Text role="alert" style={{ color: c.error }}>
          {issue.message}
        </Text>
      )}

      <View style={styles.editActions}>
        <View style={styles.editActionButton}>
          <Button
            title="Discard changes"
            variant="secondary"
            onPress={close}
          />
        </View>

        <View style={styles.editActionButton}>
          <Button title="Save changes" onPress={save} />
        </View>
      </View>

      <View style={styles.separator} />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Delete this tree"
        onPress={onDelete}
        style={styles.deleteOutline}
      >
        <Text style={styles.deleteOutlineText}>Delete tree</Text>
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    padding: 16,
    paddingBottom: 32,
    gap: 16,
  },
  field: { gap: 6 },
  header: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  title: { fontSize: 24, fontWeight: "700" },
  label: { fontSize: 16, fontWeight: "600" },
  body: { fontSize: 14, lineHeight: 20 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  result: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    gap: 6,
  },
  editActions: {
    flexDirection: "row",
    gap: 10,
  },
  editActionButton: {
    flex: 1,
  },
  deleteOutline: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#DC2626",
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 12,
  },
  deleteOutlineText: {
    color: "#DC2626",
    fontSize: 16,
    fontWeight: "600",
  },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modal: {
    width: "100%",
    maxWidth: 420,
    borderWidth: 1,
    borderRadius: 16,
    padding: 20,
    gap: 16,
  },
  modalTitle: {
    fontSize: 21,
    fontWeight: "700",
  },
  treeInfo: {
    gap: 8,
    padding: 12,
    borderRadius: 8,
    backgroundColor: "rgba(128,128,128,0.10)",
  },
  undoNote: {
    fontSize: 14,
    fontWeight: "600",
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    alignItems: "stretch",
  },
  modalButton: {
    flex: 1,
  },
  deleteButton: {
    minHeight: 48,
    backgroundColor: "#DC2626",
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 12,
  },
  deleteButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
  separator: {
    height: 1,
    backgroundColor: "#D1D5DB",
    marginVertical: 4,
  },
});
