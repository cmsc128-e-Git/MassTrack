// Pure chart helpers for Group insights. No app imports, so the check script runs them in plain Node.

// Groups in order of first appearance, so the chart follows entry order like the Sheet.
export function groupBy<T>(rows: readonly T[], key: (row: T) => string): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(key(row));
    if (group) group.push(row);
    else groups.set(key(row), [row]);
  }
  return [...groups];
}

// Plot numbers repeat across sites, and site names across locations, so a group keeps every part that tells it apart.
type Place = { name: string; location: string; plotNumber: string };
export const plotParts = (site?: Place) => (site ? [site.plotNumber, site.name, site.location] : ["No plot"]);
export const siteParts = (site?: Place) => (site ? [site.name, site.location] : ["No site"]);

// Axis ticks from 0 with at most 3 even steps of 1, 2 or 5 × 10ⁿ (1,323 → 0, 500, 1000, 1500).
export function niceTicks(max: number, minStep = 0): number[] {
  if (!(max > 0)) return [0];
  const magnitude = 10 ** Math.floor(Math.log10(max / 3));
  const step = Math.max(minStep, [1, 2, 5, 10].map((m) => m * magnitude).find((s) => max / s <= 3)!);
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
}

// 5 cm bins like the wireframe, widened 10, 20, 50, 100, 200… until the spread fits in 6 bars.
export function histogram(values: readonly number[]) {
  if (values.length === 0) return { width: 5, bins: [] };
  const min = Math.min(...values);
  const max = Math.max(...values);
  let width = 5;
  for (let i = 0; Math.floor(max / width) - Math.floor(min / width) >= 6; i++) {
    width = [10, 20, 50][i % 3] * 10 ** Math.floor(i / 3);
  }
  const first = Math.floor(min / width);
  const bins = Array.from({ length: Math.floor(max / width) - first + 1 }, (_, i) => (
    { from: (first + i) * width, to: (first + i + 1) * width, count: 0 }
  ));
  for (const value of values) bins[Math.floor(value / width) - first].count++;
  return { width, bins };
}
