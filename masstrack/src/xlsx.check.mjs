// Run: node --experimental-strip-types src/xlsx.check.mjs [out.xlsx]
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { crc32 as zlibCrc32 } from "node:zlib";
import { crc32, toXlsx } from "./xlsx.ts";

const sample = new TextEncoder().encode("Pterocarpus indicus · Los Baños");
assert.equal(crc32(sample), zlibCrc32(sample), "crc32 matches zlib");

const rows = [["#", "Species", "DBH (cm)"], [1, 'Narra & "Talisay" <b>', 12.5], [2, null, 30], [null, "Total (all rows)", 42.5]];
const file = toXlsx(rows);
assert.equal(new DataView(file.buffer).getUint32(0, true), 0x04034b50, "starts with a zip header");
const text = new TextDecoder().decode(file);
assert.ok(text.includes("Narra &amp; &quot;Talisay&quot; &lt;b&gt;"), "text is XML-escaped");
assert.ok(text.includes('<c r="C2"><v>12.5</v></c>'), "numbers stay numbers");
assert.ok(!text.includes('r="B3"'), "empty cells are omitted");
if (process.argv[2]) writeFileSync(process.argv[2], file);
console.log("toXlsx ok");
