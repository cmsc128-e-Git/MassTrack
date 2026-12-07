import { useFocusEffect, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/Button";
import { get_formula } from "@/dependencies/formulas/registry";
import { get_species_info } from "@/dependencies/species/species";
import { groupBy, histogram, niceTicks, plotParts, siteParts } from "@/insights";
import type { Entry, ProjectDocument, SurveySite } from "@/projects/model";
import { entryResults } from "@/projects/recompute";
import { loadActiveProjectId, loadProject } from "@/projects/storage";
import { useColors } from "@/theme";

// What rows can be grouped by. Rows match when all their parts match.
// Parts are shown apart, each under its field name, since a name can itself contain "·" or a comma.
// A row's plot and site come from the saved calculation it was recorded in.
const GROUPINGS: { label: string; plural: string; fields: string[]; parts: (entry: Entry, site?: SurveySite) => string[] }[] = [
  { label: "Species", plural: "species", fields: ["Species"], parts: (entry) => [get_species_info(entry.species)?.commonName ?? entry.species] },
  { label: "Plot", plural: "plots", fields: ["Plot", "Site", "Location"], parts: (_, site) => plotParts(site) },
  { label: "Site", plural: "sites", fields: ["Site", "Location"], parts: (_, site) => siteParts(site) },
];
const STATS = ["Total", "Mean", "Count"] as const;
const PLOT = 130; // tallest bar, px
const LINE = 19; // value label above a bar, name label below it

const round = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: n < 10 ? 2 : 0 });
const oneDecimal = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 1 });

// Mean and range of one measured field, skipping rows where it wasn't recorded and saying how many were skipped.
function describe(raw: readonly (number | null)[], unit: string) {
  const values = raw.filter((value): value is number => Number.isFinite(value));
  if (values.length === 0) return "Not recorded";
  const mean = get_formula("average")!.calculate(...values);
  const range = values.length > 1 ? ` · range ${oneDecimal(Math.min(...values))}–${oneDecimal(Math.max(...values))} ${unit}` : "";
  const skipped = raw.length - values.length;
  return `Mean ${oneDecimal(mean)} ${unit}${range}${skipped ? ` · ${skipped} not recorded` : ""}`;
}

// label is read aloud; lines are stacked under the bar, one per field.
type Bar = { label: string; lines: string[]; value: number | null };

// Vertical bars over 0-based gridlines; scrolls sideways when there are more groups than fit.
function Bars({ bars, ticks, width, faded }: { bars: Bar[]; ticks: number[]; width: number; faded?: boolean }) {
  const c = useColors();
  const top = ticks.at(-1) || 1;
  const below = LINE * Math.max(1, ...bars.map((bar) => bar.lines.length));
  const y = (value: number) => below + (value / top) * PLOT;
  const height = { height: PLOT + LINE + below + 8 };

  return (
    <View style={[styles.chart, height]}>
      <View style={styles.yAxis}>
        {ticks.map((tick) => (
          <Text key={tick} style={[styles.tick, { bottom: y(tick) - 8, color: c.muted }]}>{round(tick)}</Text>
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.fill} contentContainerStyle={[styles.plot, height]}>
        {ticks.map((tick) => (
          <View key={tick} style={[styles.gridline, { bottom: y(tick), backgroundColor: c.border }]} />
        ))}
        {bars.map(({ label, lines, value }, i) => (
          <View key={i} accessible accessibilityLabel={`${label}: ${value === null ? "no value" : round(value)}`} style={[styles.column, { minWidth: width + 8 }]}>
            <Text style={[styles.small, { color: c.text }]}>{value === null ? "—" : round(value)}</Text>
            <View style={{ width, height: ((value ?? 0) / top) * PLOT, borderRadius: 4, backgroundColor: c.accent, opacity: faded ? 0.35 : 1 }} />
            {/* Same height for every bar, so bars with fewer label lines still sit on the 0 gridline. */}
            <View style={{ height: below - 2 }}>
              {lines.map((line, j) => (
                <Text key={j} numberOfLines={1} style={[styles.small, { color: j ? c.muted : c.text }]}>{line}</Text>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

// In-page header like the Edit tree screen, since the Sheet stack hides its own header.
function Heading() {
  const c = useColors();
  const router = useRouter();
  const back = () => (router.canGoBack() ? router.back() : router.replace("/sheet"));

  return (
    <View style={styles.heading}>
      <Pressable role="button" aria-label="Back to Sheet" onPress={back} style={styles.back}>
        <SymbolView name={{ ios: "chevron.left", android: "chevron_left", web: "chevron_left" }} tintColor={c.text} size={24} />
      </Pressable>
      <Text role="heading" style={[styles.headingTitle, { color: c.text }]}>Group insights</Text>
    </View>
  );
}

export default function Insights() {
  const c = useColors();
  const router = useRouter();
  const [document, setDocument] = useState<ProjectDocument | null>(null);
  const [grouping, setGrouping] = useState(GROUPINGS[0]);
  const [stat, setStat] = useState<(typeof STATS)[number]>("Total");
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState(false);

  // Reload on every visit so edits and deletes made on the Sheet show up.
  useFocusEffect(useCallback(() => {
    const id = loadActiveProjectId();
    setDocument(id ? loadProject(id) : null);
  }, []));

  const entries = document?.project.data_block.entries ?? [];
  if (entries.length === 0) {
    return (
      <View style={[styles.screen, { backgroundColor: c.bg }]}>
        <View style={styles.content}><Heading /></View>
        <View style={styles.emptyScreen}>
          <Text style={[styles.title, { color: c.text }]}>No entries yet</Text>
          <Text style={[styles.note, styles.center, { color: c.muted }]}>
            Measure an individual in Input, then come back to compare groups.
          </Text>
          <View style={styles.action}>
            <Button title="+ Add entry" onPress={() => router.navigate("/input")} />
          </View>
        </View>
      </View>
    );
  }

  // ponytail: charts basal area, the only per-tree result today; switch to AGB once its verified formula is in the registry.
  const name = "basal_area";
  const formula = get_formula(name);
  const symbol = formula?.symbol ?? name;
  const unit = formula?.unit ?? "";
  // Same registry formulas as the Sheet's Total and Mean rows, so a group matches a hand-check of its rows.
  const valuesOf = (rows: Entry[]) => rows.map((entry) => entryResults(entry)[name]).filter(Number.isFinite);
  const total = (values: number[]) => get_formula("add")!.calculate(...values);

  const sites = new Map<string, SurveySite>();
  for (const batch of document?.project.data_block.calculations ?? []) {
    if (batch.site) for (const id of batch.entry_ids) sites.set(id, batch.site);
  }
  // JSON keeps the parts separate, so "North" + "Los Baños" never collides with a name that contains a separator.
  const groups = groupBy(entries, (entry) => JSON.stringify(grouping.parts(entry, sites.get(entry.entry_id))))
    .map(([key, rows]): [string[], Entry[]] => [(JSON.parse(key) as string[]).map((part) => part || "—"), rows]);
  // Read aloud with field names after the first part: "North · Upper, location Laguna".
  const spoken = (parts: string[]) => parts.map((part, i) => (i ? `${grouping.fields[i].toLowerCase()} ${part}` : part)).join(", ");
  const bars: Bar[] = groups.map(([parts, rows]) => {
    const label = spoken(parts);
    if (stat === "Count") return { label, lines: parts, value: rows.length };
    const values = valuesOf(rows);
    return { label, lines: parts, value: values.length ? get_formula(stat === "Total" ? "add" : "average")!.calculate(...values) : null };
  });
  const maxBar = Math.max(0, ...bars.map((bar) => bar.value ?? 0));
  const all = valuesOf(entries);
  const dbh = histogram(entries.map((entry) => entry.dbh_cm));
  const trees = (n: number) => `${n} ${n === 1 ? "tree" : "trees"}`;

  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={styles.content}>
      <Heading />
      <Text style={[styles.note, { color: c.text }]}>
        Displayed sheet records · {trees(entries.length)}{"\n"}
        {symbol}: {all.length ? `${oneDecimal(total(all))} ${unit}` : "—"} · {groups.length} {groups.length === 1 ? grouping.label.toLowerCase() : grouping.plural}
      </Text>

      <View style={styles.field}>
        <View style={styles.labelRow}>
          <Text style={[styles.label, { color: c.text }]}>Group by</Text>
          <Pressable role="button" aria-label="About grouping" aria-expanded={info} onPress={() => setInfo(!info)} style={[styles.info, { borderColor: c.border }]}>
            <Text style={[styles.label, { color: c.text }]}>i</Text>
          </Pressable>
        </View>
        {info && (
          <Text style={[styles.note, { color: c.muted }]}>
            Rows on the Sheet that share a {grouping.label.toLowerCase()} are combined into one bar, using the same formulas as the Sheet.
          </Text>
        )}
        <Pressable
          role="button"
          aria-label={`Group by ${grouping.label}`}
          aria-expanded={open}
          onPress={() => setOpen(!open)}
          style={[styles.select, { backgroundColor: c.surface, borderColor: c.border }]}
        >
          <Text style={[styles.selectText, { color: c.text }]}>{grouping.label}</Text>
          <SymbolView name={{ ios: "chevron.down", android: "expand_more", web: "expand_more" }} tintColor={c.text} size={20} />
        </Pressable>
        {open && GROUPINGS.map((option) => (
          <Pressable
            key={option.label}
            role="option"
            aria-label={option.label}
            aria-selected={option === grouping}
            onPress={() => { setGrouping(option); setOpen(false); }}
            style={[styles.select, { backgroundColor: c.surface, borderColor: c.border }]}
          >
            <Text style={[styles.selectText, { color: c.text }]}>{option.label}</Text>
            {option === grouping && <SymbolView name={{ ios: "checkmark", android: "check", web: "check" }} tintColor={c.accent} size={20} />}
          </Pressable>
        ))}
      </View>

      <View role="radiogroup" aria-label="Statistic" style={styles.chips}>
        {STATS.map((option) => {
          const selected = option === stat;
          const label = option === "Count" ? option : `${option} ${symbol}`;
          return (
            <Pressable
              key={option}
              role="radio"
              aria-checked={selected}
              aria-label={label}
              onPress={() => setStat(option)}
              style={[styles.chip, selected ? { backgroundColor: c.accent, borderColor: c.accent } : { backgroundColor: c.surface, borderColor: c.border }]}
            >
              <Text style={[styles.label, { color: selected ? c.onAccent : c.text }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Text style={[styles.cardTitle, { color: c.text }]}>
          {stat === "Count" ? "Trees" : `${stat === "Total" ? "" : "Mean "}${symbol}`} by {grouping.label.toLowerCase()}{stat === "Count" ? "" : ` · ${unit} (rounded)`}
        </Text>
        {stat !== "Count" && all.length === 0 ? (
          <Text style={[styles.note, { color: c.muted }]}>No {symbol} results saved in these rows yet. Count and the DBH chart still work.</Text>
        ) : (
          <Bars bars={bars} ticks={niceTicks(maxBar, stat === "Count" ? 1 : 0)} width={48} faded />
        )}
      </View>

      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Text style={[styles.cardTitle, { color: c.text }]}>DBH distribution · {trees(entries.length)}</Text>
        <Bars
          bars={dbh.bins.map(({ from, to, count }) => ({ label: `${from} to under ${to} cm`, lines: [`${from}–<${to}`], value: count }))}
          ticks={niceTicks(Math.max(...dbh.bins.map((bin) => bin.count)), 1)}
          width={36}
        />
        <Text style={[styles.small, styles.center, { color: c.muted }]}>DBH (cm) · {dbh.width} cm bins</Text>
      </View>

      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Text style={[styles.cardTitle, { color: c.text }]}>Measurements by {grouping.label.toLowerCase()}</Text>
        {groups.map(([[first, ...rest], rows], i) => (
          <View key={i} style={styles.group}>
            <Text style={[styles.label, { color: c.text }]}>{first} · {trees(rows.length)}</Text>
            {[
              ...rest.map((part, j) => [grouping.fields[j + 1], part]),
              ["DBH", describe(rows.map((entry) => entry.dbh_cm), "cm")],
              ["Height", describe(rows.map((entry) => entry.height_m), "m")],
            ].map(([field, text]) => (
              <View key={field} style={styles.statRow}>
                <Text style={[styles.note, styles.statName, { color: c.muted }]}>{field}</Text>
                <Text style={[styles.note, styles.fill, { color: c.text }]}>{text}</Text>
              </View>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, alignSelf: "center", width: "100%", maxWidth: 720, padding: 16, gap: 12, paddingBottom: 32 },
  screen: { flex: 1 },
  heading: { flexDirection: "row", alignItems: "center", gap: 4, marginLeft: -12 },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  headingTitle: { fontSize: 22, fontWeight: "700" },
  note: { fontSize: 14, lineHeight: 20 },
  center: { textAlign: "center" },
  field: { gap: 8 },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  label: { fontSize: 14, fontWeight: "500" },
  info: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  select: { minHeight: 48, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  selectText: { fontSize: 16 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 44, borderWidth: 1, borderRadius: 22, paddingHorizontal: 14, justifyContent: "center" },
  card: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 12 },
  cardTitle: { fontSize: 14, fontWeight: "700" },
  group: { gap: 2 },
  statRow: { flexDirection: "row", gap: 8 },
  statName: { width: 68 },
  chart: { flexDirection: "row", height: PLOT + 2 * LINE + 8 },
  yAxis: { width: 34 },
  tick: { position: "absolute", right: 4, fontSize: 12, lineHeight: 16 },
  fill: { flex: 1 },
  // Same height as the chart so gridlines and ticks share one baseline.
  plot: { flexGrow: 1, height: PLOT + 2 * LINE + 8, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-around", gap: 4 },
  gridline: { position: "absolute", left: 0, right: 0, height: StyleSheet.hairlineWidth },
  column: { alignItems: "center", gap: 2 },
  small: { fontSize: 12, lineHeight: LINE - 2 },
  emptyScreen: { flex: 1, padding: 16, gap: 12, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 24, fontWeight: "700" },
  action: { width: "100%", maxWidth: 320 },
});
