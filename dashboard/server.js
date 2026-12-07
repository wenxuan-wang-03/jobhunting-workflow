// Tiny local Node server for the dashboard. No external dependencies.
// Serves dashboard.html and the CSVs in this folder on 127.0.0.1:8420,
// and accepts validated outcome and calendar updates.
//
// The server binds to the loopback address only (127.0.0.1), never to all
// interfaces. /api/health returns the service name and a fingerprint of
// the data directory, so a launcher can confirm the response comes from
// this dashboard and not from another service on the same port.
//
// createDashboardServer(dir) is exported so tests can run the server
// against a temporary directory. Running this file directly serves the
// dashboard folder next to it.

import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { readFileSync, existsSync, realpathSync } from "node:fs";
import { join, dirname, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveTrackerRow, formatLocalDate } from "./shared-model.js";
import { readCSV, snapshot, validateSnapshot, writeFilesAtomically } from "./csv-store.js";

export const HOST = "127.0.0.1";
export const PORT = 8420;
export const SERVICE_NAME = "job-application-dashboard";

const CSV_FILES = {
  "tracker.csv": "tracker.csv",
  "job_pool.csv": "job_pool.csv",
  "application_log.csv": "application_log.csv",
  "blocker_queue.csv": "blocker_queue.csv",
  "follow_up.csv": "follow_up.csv",
};

export const TRACKER_HEADER = ["Application ID", "Industry", "Company", "Program", "Position", "Job ID", "Apply Date", "Interview 1", "Interview 2", "OT", "Video Interview", "Offer Date", "Reject Date", "Notes", "Source", "Current Status", "Last Email Update", "Email Message ID"];
// Old tracker schema (16 columns, no Application ID or Job ID). Old files
// still work: match by company plus title, update when exactly one row
// matches, and report ambiguity when several match.
export const OLD_TRACKER_HEADER = ["Industry", "Company", "Program", "Position", "Apply Date", "Interview 1", "Interview 2", "OT", "Video Interview", "Offer Date", "Reject Date", "Notes", "Source", "Current Status", "Last Email Update", "Email Message ID"];
export const JOB_POOL_HEADER = ["application_id", "company", "title", "job_id", "location", "url", "posted_date", "deadline", "match_reason", "main_gaps", "suggested_resume_version", "source", "field_origin", "status", "current_stage", "record_type", "cohort_match_status"];
export const FOLLOW_UP_HEADER = ["application_id", "date", "company", "title", "job_id", "event", "notes"];

// Directory fingerprint, the one algorithm used by the server and by
// every launcher: SHA-256 of the real (symlink-resolved) absolute path of
// the dashboard directory, hex, first 16 characters. Two directories
// with the same fingerprint are the same dashboard; different
// fingerprints mean different dashboards, even on the same port.
export function dataDirFingerprint(dir) {
  return createHash("sha256").update(realpathSync(dir)).digest("hex").slice(0, 16);
}

function sendJson(res, code, obj) {
  res.writeHead(code, { "Content-Type": "application/json" });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => { data += chunk; });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

// Load every CSV with a per-file status. "no records yet" (an empty or
// missing file) is reported as missing, a read failure as error, and the
// two are never confused with each other.
function loadAll(dir) {
  const files = {};
  const data = {};
  for (const [key, file] of Object.entries(CSV_FILES)) {
    const path = join(dir, file);
    if (!existsSync(path)) {
      files[key] = { status: "missing", error: "Data file is missing: " + file };
      data[key] = [];
      continue;
    }
    try {
      data[key] = readCSV(path).objects;
      files[key] = { status: "ok", rows: data[key].length };
    } catch (err) {
      files[key] = { status: "error", error: "Data file could not be read: " + file + " (" + String(err && err.message ? err.message : err) + ")" };
      data[key] = [];
    }
  }
  const overall = Object.values(files).every((f) => f.status === "ok") ? "ok" : "partial";
  return { status: overall, files, data };
}

function rowsToTable(header, objects) {
  return [header, ...objects.map((o) => header.map((h) => o[h] ?? ""))];
}

// Update one tracker row, resolved by Application ID, then company + Job
// ID, then company + title. Ambiguous matches return 409 with candidates.
function updateTrackerRow(dir, criteria, patch) {
  const path = join(dir, "tracker.csv");
  if (!existsSync(path)) return { ok: false, code: 404, error: "Data file is missing: tracker.csv" };
  const snap = snapshot(path);
  const headerOk = validateSnapshot(snap, TRACKER_HEADER) || validateSnapshot(snap, OLD_TRACKER_HEADER);
  if (!headerOk) {
    return { ok: false, code: 409, error: "Tracker header does not match the expected schema. Refusing to write." };
  }
  const current = readCSV(path);
  const resolved = resolveTrackerRow(current.objects, criteria);
  if (resolved.status === "ambiguous") {
    return { ok: false, code: 409, error: resolved.error, candidates: resolved.candidates };
  }
  if (resolved.status !== "ok") {
    return { ok: false, code: 404, error: resolved.error };
  }
  const updated = { ...current.objects[resolved.index], ...patch };
  const objects = current.objects.map((o, i) => (i === resolved.index ? updated : o));
  writeFilesAtomically([{ path, rows: rowsToTable(current.header, objects) }]);
  return { ok: true, row: updated };
}

const ALLOWED_OUTCOME_STATUSES = new Set(["Applied", "Submitted", "Confirmation", "Interview", "Rejected", "Offer"]);

export function createDashboardServer(dir) {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${HOST}:${PORT}`);
      if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/dashboard.html")) {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(readFileSync(join(dir, "dashboard.html"), "utf8"));
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/health") {
        sendJson(res, 200, {
          service: SERVICE_NAME,
          host: HOST,
          port: PORT,
          dataDirFingerprint: dataDirFingerprint(dir),
        });
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/data") {
        sendJson(res, 200, loadAll(dir));
        return;
      }
      if (req.method === "GET" && url.pathname.startsWith("/api/csv/")) {
        const name = url.pathname.slice("/api/csv/".length);
        if (!CSV_FILES[name]) { sendJson(res, 404, { error: "Unknown CSV file." }); return; }
        const path = join(dir, CSV_FILES[name]);
        if (!existsSync(path)) { sendJson(res, 404, { error: "Data file is missing: " + name }); return; }
        res.writeHead(200, { "Content-Type": "text/csv" });
        res.end(readFileSync(path, "utf8"));
        return;
      }
      if (req.method === "POST" && url.pathname === "/api/outcome") {
        const body = JSON.parse(await readBody(req));
        const { applicationId, jobId, company, title, status, offerDate, rejectDate } = body;
        if (!company && !applicationId) { sendJson(res, 400, { error: "An Application ID, or a company and title, is required." }); return; }
        if (!status || !ALLOWED_OUTCOME_STATUSES.has(status)) {
          sendJson(res, 400, { error: "status must be one of: Applied, Submitted, Confirmation, Interview, Rejected, Offer." });
          return;
        }
        const today = formatLocalDate(new Date());
        const patch = { "Current Status": status };
        if (status === "Offer") patch["Offer Date"] = offerDate || today;
        if (status === "Rejected") patch["Reject Date"] = rejectDate || today;
        const result = updateTrackerRow(dir, { applicationId, jobId, company, title }, patch);
        if (!result.ok) { sendJson(res, result.code || 409, { ok: false, error: result.error, candidates: result.candidates }); return; }
        sendJson(res, 200, { ok: true, row: result.row });
        return;
      }
      if (req.method === "POST" && url.pathname === "/api/event") {
        const body = JSON.parse(await readBody(req));
        const { applicationId, jobId, date, company, title, event, notes, newStatus, basis } = body;
        if (!date || !company || !title || !event) { sendJson(res, 400, { error: "date, company, title, and event are required." }); return; }
        // Adding an event must NOT change the application status on its
        // own. A stage change needs an explicit newStatus plus a basis,
        // and both are validated here.
        let statusPatch = null;
        if (newStatus !== undefined && newStatus !== null && newStatus !== "") {
          if (!ALLOWED_OUTCOME_STATUSES.has(newStatus)) {
            sendJson(res, 400, { error: "newStatus must be one of: Applied, Submitted, Confirmation, Interview, Rejected, Offer." });
            return;
          }
          if (!basis || !String(basis).trim()) {
            sendJson(res, 400, { error: "A stage change needs a basis: what confirmed it (success page, ATS status, or confirmation email)." });
            return;
          }
          statusPatch = { "Current Status": newStatus };
          if (newStatus === "Offer") statusPatch["Offer Date"] = formatLocalDate(new Date());
          if (newStatus === "Rejected") statusPatch["Reject Date"] = formatLocalDate(new Date());
        }
        const trackerPath = join(dir, "tracker.csv");
        if (!existsSync(trackerPath)) { sendJson(res, 404, { ok: false, error: "Data file is missing: tracker.csv" }); return; }
        const tracker = readCSV(trackerPath);
        const resolved = resolveTrackerRow(tracker.objects, { applicationId, jobId, company, title });
        if (resolved.status === "ambiguous") {
          sendJson(res, 409, { ok: false, error: resolved.error, candidates: resolved.candidates });
          return;
        }
        if (resolved.status !== "ok") { sendJson(res, 404, { ok: false, error: resolved.error }); return; }
        const matched = tracker.objects[resolved.index];
        // Canonical values come from the matched tracker row, never from
        // hand-typed request fields: a right ID with a wrong title must
        // not save an event whose ID points to one job and whose text
        // shows another.
        const canonicalCompany = String(matched.Company ?? "").trim();
        const canonicalTitle = String(matched.Program ?? "").trim();
        const canonicalJobId = String(matched["Job ID"] ?? "").trim();
        const suppliedDiffers =
          (company && company.trim() !== canonicalCompany) ||
          (title && title.trim() !== canonicalTitle);
        const followPath = join(dir, "follow_up.csv");
        const follow = existsSync(followPath) ? readCSV(followPath) : { header: FOLLOW_UP_HEADER, objects: [] };
        const followHeader = follow.header.length > 0 ? follow.header : FOLLOW_UP_HEADER;
        // Refuse to save an event the header cannot hold. rowsToTable()
        // writes only the columns in the header, so a follow_up.csv
        // missing the `event` column used to return 200 ok:true while
        // silently dropping the event text - the user thought the
        // interview was recorded and it was not. Check every column
        // this event writes before touching any file, name the missing
        // ones, and leave both files unchanged so the user can fix the
        // header and retry instead of believing a save succeeded.
        const missingFollowColumns = FOLLOW_UP_HEADER.filter((h) => !followHeader.includes(h));
        if (missingFollowColumns.length > 0) {
          sendJson(res, 400, {
            ok: false,
            error: "follow_up.csv is missing column(s): " + missingFollowColumns.join(", ") + ". The event was not saved. Add the missing column(s) to the follow_up.csv header and try again.",
            missingColumns: missingFollowColumns,
          });
          return;
        }
        const newEvent = {
          application_id: String(matched["Application ID"] ?? applicationId ?? ""),
          date, company: canonicalCompany, title: canonicalTitle,
          job_id: canonicalJobId,
          event, notes: notes ?? "",
        };
        const followRows = rowsToTable(followHeader, [...follow.objects, newEvent]);
        const ops = [{ path: followPath, rows: followRows }];
        if (statusPatch) {
          const updated = { ...matched, ...statusPatch };
          const objects = tracker.objects.map((o, i) => (i === resolved.index ? updated : o));
          ops.push({ path: trackerPath, rows: rowsToTable(tracker.header, objects) });
        }
        writeFilesAtomically(ops);
        sendJson(res, 200, {
          ok: true,
          applicationId: newEvent.application_id,
          company: canonicalCompany,
          title: canonicalTitle,
          jobId: canonicalJobId,
          suppliedDiffersFromTracker: suppliedDiffers,
          note: suppliedDiffers ? "The supplied company/title differed from the matched tracker row; the tracker row values were used." : undefined,
        });
        return;
      }
      // Static files inside this folder only.
      const safe = normalize(join(dir, url.pathname));
      if (!safe.startsWith(dir) || !existsSync(safe) || extname(safe) !== ".js") {
        sendJson(res, 404, { error: "Not found." });
        return;
      }
      res.writeHead(200, { "Content-Type": "text/javascript" });
      res.end(readFileSync(safe, "utf8"));
    } catch (err) {
      sendJson(res, 500, { error: String(err && err.message ? err.message : err) });
    }
  });
  return server;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const DIR = dirname(fileURLToPath(import.meta.url));
  const server = createDashboardServer(DIR);
  server.listen(PORT, HOST, () => {
    console.log(`Dashboard running at http://${HOST}:${PORT}/dashboard.html`);
  });
}
