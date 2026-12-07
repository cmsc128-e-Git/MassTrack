// Run: node --experimental-strip-types src/insights.check.mjs
import assert from "node:assert/strict";
import { groupBy, histogram, niceTicks, plotParts, siteParts } from "./insights.ts";

const rows = [{ s: "Narra" }, { s: "Mahogany" }, { s: "Narra" }];
assert.deepEqual(groupBy(rows, (r) => r.s).map(([k, g]) => [k, g.length]), [["Narra", 2], ["Mahogany", 1]]);

// Two sites that both have a "Plot 01" stay two plots, and same-named sites in different places stay two sites.
const north = { name: "North", location: "Laguna", plotNumber: "Plot 01" };
const south = { name: "South", location: "Laguna", plotNumber: "Plot 01" };
const trees = [{ site: north, dbh: 10 }, { site: south, dbh: 30 }, { site: undefined, dbh: 5 }];
const mean = (g) => g.reduce((sum, t) => sum + t.dbh, 0) / g.length;
assert.deepEqual(groupBy(trees, (t) => JSON.stringify(plotParts(t.site))).map(([, g]) => mean(g)), [10, 30, 5]);
const otherNorth = { ...north, location: "Quezon" };
assert.equal(groupBy([north, otherNorth], (s) => JSON.stringify(siteParts(s))).length, 2);
assert.deepEqual(plotParts(undefined), ["No plot"]);

assert.deepEqual(niceTicks(1323), [0, 500, 1000, 1500]);
assert.deepEqual(niceTicks(2, 1), [0, 1, 2]);
assert.deepEqual(niceTicks(1, 1), [0, 1], "counts never get half steps");
assert.deepEqual(niceTicks(0), [0]);

// The wireframe's 8 trees: 2, 2, 2, 1, 1 in 5 cm bins from 20 cm.
const dbh = [32.5, 28.1, 41.0, 36.8, 24.3, 22.0, 31.0, 27.6];
const { width, bins } = histogram(dbh);
assert.equal(width, 5);
assert.deepEqual(bins.map((b) => [b.from, b.count]), [[20, 2], [25, 2], [30, 2], [35, 1], [40, 1]]);
assert.equal(histogram([0.5, 100]).width, 20, "wide spreads use wider bins");
assert.deepEqual(histogram([]).bins, []);
const wide = histogram([5, 3500]);
assert.equal(wide.width, 1000, "keeps widening past 500");
assert.ok(wide.bins.length <= 6, "never more than 6 bins");
console.log("insights ok");
