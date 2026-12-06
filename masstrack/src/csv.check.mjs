// Run: node --experimental-strip-types src/csv.check.mjs
import assert from "node:assert/strict";
import { toCsv } from "./csv.ts";

assert.equal(
  toCsv([["Species", "DBH (cm)"], ['Rhizophora "red", mangle', 12.5], ["=HYPERLINK()", null], [-1, "line\nbreak"]]),
  '﻿Species,DBH (cm)\r\n"Rhizophora ""red"", mangle",12.5\r\n\'=HYPERLINK(),\r\n-1,"line\nbreak"\r\n',
);
console.log("toCsv ok");
