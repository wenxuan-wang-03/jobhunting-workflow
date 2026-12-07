// Public-package check: reject filled starter databases and forbidden
// private artifacts before a public release. No external dependencies.
// Run from the repo root: node scripts/check-public-package.js
// Exit code 0 means the package is clean; 1 means it must not be published.
//
// This file contains NO personal names, schools, employers, or cities,
// not even split into fragments, concatenated, or encoded. The generic
// checks below are structural: starter CSVs must be header-only and
// contain no email address, no filled personal template or personal
// document may exist, and no file may contain a word from the
// maintainer's local list.
//
// Maintainer-private words: create a file named
// .maintainer-sensitive-words.txt in the repo root, one word per line.
// That file is git-ignored and must never be committed. The checker
// loads it when present and checks every file against those words, in
// addition to the generic checks. This repo ships no such file, so a
// public download has no maintainer words to leak.
//
// The checker scans every file in the repo, including scripts/ itself.
// It skips only .git, node_modules, and the maintainer-words file
// (which is the word list, not content to scan).

import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export const MAINTAINER_WORDS_FILE = ".maintainer-sensitive-words.txt";

// The fictional marker used by tests. It is a marker, not a real word:
// tests write this exact string into a temporary copy and expect the
// checker to flag it only when the same string is listed in that copy's
// maintainer-words file.
export const TEST_MARKER = "FICT-TEST-MARKER";

const FILLED_TEMPLATE_NAMES = new Set([
  "candidate_profile.json",
  "candidate_profile.draft.json",
  "application_rules.md",
  "candidate-materials.md",
  "application-progress.json",
]);

const STARTER_CSVS = [
  "dashboard/tracker.csv",
  "dashboard/job_pool.csv",
  "dashboard/application_log.csv",
  "dashboard/blocker_queue.csv",
  "dashboard/follow_up.csv",
];

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (entry === ".git" || entry === "node_modules") continue;
    const path = join(dir, entry);
    const stat = statSync(path);
    if (stat.isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

function csvHasDataRows(text) {
  const lines = String(text).replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const data = lines.slice(1).filter((l) => l.trim() !== "");
  return data.length > 0;
}

// Load maintainer-private words from the local file, when it exists.
// Returns [] when the file is absent. Blank lines are ignored.
export function loadMaintainerWords(root = ROOT) {
  const path = join(root, MAINTAINER_WORDS_FILE);
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8")
    .split("\n")
    .map((w) => w.trim())
    .filter((w) => w !== "");
}

export function checkRepo(root = ROOT) {
  const errors = [];
  const files = walk(root);
  const maintainerWords = loadMaintainerWords(root);

  // 1. Starter CSVs must be header-only and contain no email address.
  for (const rel of STARTER_CSVS) {
    const path = join(root, rel);
    if (!existsSync(path)) {
      errors.push("Missing starter CSV: " + rel);
      continue;
    }
    const text = readFileSync(path, "utf8");
    if (csvHasDataRows(text)) {
      errors.push("Starter CSV has data rows (must be header-only): " + rel);
    }
    if (EMAIL_PATTERN.test(text)) {
      errors.push("Starter CSV contains an email address: " + rel);
    }
  }

  // 2. No filled personal template or personal document may exist.
  for (const path of files) {
    const name = path.split(/[\\/]/).pop();
    if (FILLED_TEMPLATE_NAMES.has(name)) {
      errors.push("Filled personal template must not be published: " + relative(root, path));
    }
    if (/\.(docx|pdf|doc)$/i.test(name)) {
      errors.push("Personal document must not be published: " + relative(root, path));
    }
  }

  // 3. Maintainer-private words, when the local file exists, must not
  // appear in any file. Every directory is scanned, including scripts/.
  // The maintainer-words file itself is skipped: it is the list, not
  // content to scan.
  if (maintainerWords.length > 0) {
    for (const path of files) {
      const rel = relative(root, path);
      if (rel === MAINTAINER_WORDS_FILE) continue;
      let text;
      try {
        text = readFileSync(path, "utf8");
      } catch {
        continue;
      }
      const lower = text.toLowerCase();
      for (const word of maintainerWords) {
        if (lower.includes(word.toLowerCase())) {
          errors.push("Maintainer-sensitive word found in " + rel);
          break;
        }
      }
    }
  }

  return errors;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const errors = checkRepo(ROOT);
  if (errors.length > 0) {
    console.error("Public-package check FAILED:");
    for (const e of errors) console.error(" - " + e);
    process.exit(1);
  }
  console.log("Public-package check passed.");
}
