// Node-only CSV file read/write: snapshots, validation, atomic writes.
// Imports only the pure parse/serialize helpers from shared-model.js.
// The browser never loads this file.
import { readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { parseCSV, parseCSVObjects, serializeCSV } from "./shared-model.js";

export { parseCSV, parseCSVObjects, serializeCSV };

// Read a CSV file and return { header, rows, objects, text }.
export function readCSV(filePath) {
  const text = readFileSync(filePath, "utf8");
  const rows = parseCSV(text);
  const header = rows.length > 0 ? rows[0] : [];
  return { header, rows, objects: parseCSVObjects(text), text };
}

// Take a snapshot of a file: its current text, header, and row count.
export function snapshot(filePath) {
  if (!existsSync(filePath)) return null;
  const current = readCSV(filePath);
  return { path: filePath, text: current.text, header: current.header, rowCount: current.rows.length };
}

// A snapshot is valid when the header still matches the expected header.
export function validateSnapshot(snap, expectedHeader) {
  if (!snap) return false;
  if (!expectedHeader) return true;
  return JSON.stringify(snap.header) === JSON.stringify(expectedHeader);
}

// Write rows atomically: write a temp file, then rename it over the target.
export function writeCSVAtomic(filePath, rows) {
  const tmp = filePath + ".tmp";
  writeFileSync(tmp, serializeCSV(rows), "utf8");
  renameSync(tmp, filePath);
}

// Write several files atomically as a group. On failure, restore every
// file from its snapshot and rethrow, so a failed multi-file update rolls back.
export function writeFilesAtomically(ops) {
  const snaps = ops.map((op) => ({ op, snap: snapshot(op.path) }));
  const temps = [];
  try {
    for (const { op } of snaps) {
      const tmp = op.path + ".tmp";
      writeFileSync(tmp, serializeCSV(op.rows), "utf8");
      temps.push(tmp);
    }
    snaps.forEach(({ op }, i) => renameSync(temps[i], op.path));
  } catch (err) {
    for (const { snap } of snaps) {
      if (snap) writeFileSync(snap.path, snap.text, "utf8");
    }
    throw err;
  }
}
