import type { Cell } from "@/sortRows";

// Text starting with these runs as a formula when opened in a spreadsheet, so it is kept as plain text.
const FORMULA_START = /^[=+\-@]/;

function csvCell(cell: Cell): string {
  if (cell === null) return "";
  if (typeof cell === "number") return String(cell);
  const text = FORMULA_START.test(cell) ? `'${cell}` : cell;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

// RFC 4180 CSV. The BOM makes Excel read the file as UTF-8, so species names keep their accents.
export const toCsv = (rows: Cell[][]) => "﻿" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
