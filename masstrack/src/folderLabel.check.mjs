// Run: node --experimental-strip-types src/folderLabel.check.mjs
import assert from "node:assert/strict";
import { folderLabel } from "./folderLabel.ts";

const tree = "content://com.android.externalstorage.documents/tree/";
assert.equal(folderLabel(`${tree}primary%3ADownload`), "Download");
assert.equal(folderLabel(`${tree}primary%3ADocuments%2FMassTrack`), "Documents/MassTrack");
assert.equal(folderLabel(`${tree}primary%3A`), "Internal storage");
assert.equal(folderLabel("file:///private/var/mobile/Library/Mobile%20Documents/Field%20Data/"), "Field Data");
console.log("folderLabel ok");
