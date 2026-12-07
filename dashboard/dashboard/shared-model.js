// Browser-safe shared model: CSV parsing, status classification, job
// matching, and local-date helpers. No Node imports and no file-system access.
// This file is the ONE shared logic used by both the Node server and the
// browser dashboard: dashboard.html imports it directly as an ES module,
// and the Node server imports it too. There is exactly one classification
// logic, not one copy on the server and another in the page.
// No external dependencies.

// Parse CSV text into an array of rows (arrays of strings).
// Handles quoted fields, commas inside quotes, and doubled quotes.
export function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  const clean = String(text ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') { field += '"'; i++; }
        else { inQuotes = false; }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field); field = "";
    } else if (ch === "\n") {
      row.push(field); field = "";
      rows.push(row); row = [];
    } else {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  // Drop a trailing empty row produced by a final newline.
  while (rows.length > 0 && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === "") {
    rows.pop();
  }
  return rows;
}

export function parseCSVObjects(text) {
  const rows = parseCSV(text);
  if (rows.length === 0) return [];
  const header = rows[0];
  return rows.slice(1).filter((r) => r.some((c) => String(c ?? "").trim() !== "")).map((r) => {
    const obj = {};
    header.forEach((h, i) => { obj[h] = r[i] ?? ""; });
    return obj;
  });
}

function escapeField(value) {
  const s = String(value ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

export function serializeCSV(rows) {
  return rows.map((r) => r.map(escapeField).join(",")).join("\n") + "\n";
}

export function serializeCSVObjects(header, objects) {
  const rows = [header, ...objects.map((o) => header.map((h) => o[h] ?? ""))];
  return serializeCSV(rows);
}

// ---------------------------------------------------------------------------
// Local calendar days. Date-only fields (interview, follow-up, outcome
// dates) are calendar days in the user's local timezone, never UTC
// instants. A date string "2026-12-07" means that local day, wherever the
// user is, and formatting a Date uses local getters, never toISOString.
// ---------------------------------------------------------------------------

// Parse a YYYY-MM-DD string into a Date at local midnight, or null.
export function parseLocalDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? "").trim());
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

// Format a Date as YYYY-MM-DD using local getters.
export function formatLocalDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function todayLocalString(now = new Date()) {
  return formatLocalDate(now);
}

// Ordinal day number for a local calendar day, timezone independent.
export function localDayNumber(date) {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
}

export function dayNumberOf(value) {
  const d = parseLocalDate(value);
  return d ? localDayNumber(d) : null;
}

// ---------------------------------------------------------------------------
// Status classification. This is the single shared mapping for tracker
// rows and pool rows. Unknown statuses are never silently treated as
// Applied: they keep their original text and are marked Needs review.
// ---------------------------------------------------------------------------

export function norm(value) {
  return String(value ?? "").trim().toLowerCase();
}

// Map a raw status string to a category. An explicitly filled Current
// Status always decides first: a row whose status says Rejected is
// Rejected even if it still has an earlier Offer Date, and a row whose
// status says Offer is Offer even if it still has an earlier Reject
// Date. History dates are preserved, never deleted, but they do not
// override the latest explicit status. Only when the status is empty
// are the date columns used to infer a status, in this order: Offer
// Date, Reject Date, an interview date, Apply Date, otherwise Pending.
export function classifyStatus(rawStatus, row = {}) {
  const status = norm(rawStatus);
  if (status === "applied" || status === "submitted" || status === "confirmation") return "Applied";
  if (status === "interview" || status === "interview 1" || status === "interview 2") return "Interview";
  if (status === "rejected") return "Rejected";
  if (status === "offer") return "Offer";
  if (status === "saved") return "Saved";
  if (status === "draft") return "Draft";
  if (status === "blocked") return "Blocked";
  if (status === "pending") return "Pending";
  if (status === "needs user") return "Needs user";
  if (status !== "") return "Needs review";
  // Status is empty: infer from dates only.
  if (String(row["Offer Date"] ?? row.offer_date ?? "").trim() !== "") return "Offer";
  if (String(row["Reject Date"] ?? row.reject_date ?? "").trim() !== "") return "Rejected";
  if (
    String(row["Interview 1"] ?? "").trim() !== "" ||
    String(row["Interview 2"] ?? "").trim() !== "" ||
    String(row["Video Interview"] ?? "").trim() !== "" ||
    String(row.interview_date ?? "").trim() !== ""
  ) return "Interview";
  if (String(row["Apply Date"] ?? row.apply_date ?? "").trim() !== "") return "Applied";
  return "Pending";
}

// Classify one tracker row by Current Status and its date columns.
export function classifyTrackerRow(row) {
  return classifyStatus(row["Current Status"], row);
}

// Same as classifyTrackerRow, plus the display label. Unknown statuses keep
// their original text as the label so nothing is silently relabelled.
export function classifyTrackerRowDetail(row) {
  const category = classifyTrackerRow(row);
  const raw = String(row["Current Status"] ?? "").trim();
  return { category, label: category === "Needs review" ? raw : category };
}

// Classify one pool row. Pool rows use lowercase `status`.
export function classifyPoolRow(row) {
  return classifyStatus(row.status, row);
}

export function countTracker(rows) {
  const counts = { applied: 0, pending: 0, draft: 0, saved: 0, blocked: 0, needsUser: 0, needsReview: 0, interview: 0, rejected: 0, offer: 0, total: rows.length };
  for (const row of rows) {
    const kind = classifyTrackerRow(row);
    if (kind === "Applied") counts.applied++;
    else if (kind === "Pending") counts.pending++;
    else if (kind === "Draft") counts.draft++;
    else if (kind === "Saved") counts.saved++;
    else if (kind === "Blocked") counts.blocked++;
    else if (kind === "Needs user") counts.needsUser++;
    else if (kind === "Needs review") counts.needsReview++;
    else if (kind === "Interview") counts.interview++;
    else if (kind === "Rejected") counts.rejected++;
    else if (kind === "Offer") counts.offer++;
  }
  return counts;
}

// Pool counts exclude company_summary rows. Dates and JD match the exact role.
export function countPool(rows) {
  const real = rows.filter((r) => norm(r.record_type) !== "company_summary");
  const counts = { applied: 0, pending: 0, draft: 0, saved: 0, blocked: 0, needsUser: 0, needsReview: 0, interview: 0, rejected: 0, offer: 0, total: real.length };
  for (const row of real) {
    const kind = classifyPoolRow(row);
    if (kind === "Applied") counts.applied++;
    else if (kind === "Pending") counts.pending++;
    else if (kind === "Draft") counts.draft++;
    else if (kind === "Saved") counts.saved++;
    else if (kind === "Blocked") counts.blocked++;
    else if (kind === "Needs user") counts.needsUser++;
    else if (kind === "Needs review") counts.needsReview++;
    else if (kind === "Interview") counts.interview++;
    else if (kind === "Rejected") counts.rejected++;
    else if (kind === "Offer") counts.offer++;
  }
  return counts;
}

// Split pending pool roles into confirmed-open vs not-open / unclear.
export function pendingSplit(poolRows) {
  const confirmed = [];
  const unclear = [];
  for (const row of poolRows) {
    if (norm(row.record_type) === "company_summary") continue;
    const status = norm(row.status);
    if (status !== "pending" && status !== "needs user") continue;
    const match = norm(row.cohort_match_status);
    if (match === "confirmed open" || match === "confirmed-open" || match === "open") confirmed.push(row);
    else unclear.push(row);
  }
  return { confirmed, unclear };
}

// Combine open blocker rows with Pending / Needs user / Blocked
// tracker roles, keeping every item. The caller filters the tracker
// rows to those three categories; Draft, Saved, Applied and ended
// rows never reach the queue. A Blocked row with no separate
// blocker_queue.csv entry still appears here from the tracker alone.
export function actionQueue(blockerRows, queueRows) {
  const queue = [];
  for (const b of blockerRows || []) {
    queue.push({ kind: "blocker", applicationId: b.application_id || "", company: b.company, title: b.title, job_id: b.job_id, detail: b.blocker, needsUser: b.needs_user });
  }
  for (const p of queueRows || []) {
    queue.push({ kind: "pending", applicationId: p["Application ID"] || "", company: p.Company, title: p.Program, job_id: p["Job ID"] || "", detail: p.Notes || p["Current Status"], needsUser: "" });
  }
  return queue;
}

// Events in the next `days` days from `now`, sorted by date. The window is
// inclusive: today through today + days. Day 7 is included, day 8 is not.
export function upcomingEvents(followUpRows, days = 7, now = new Date()) {
  const startDay = localDayNumber(now);
  return (followUpRows || [])
    .filter((r) => {
      const d = dayNumberOf(r.date);
      return d !== null && d >= startDay && d <= startDay + days;
    })
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

export function sameRole(aCompany, aTitle, bCompany, bTitle) {
  return norm(aCompany) === norm(bCompany) && norm(aTitle) === norm(bTitle);
}

// Find a row in a parsed CSV that matches company + title, case-insensitive.
export function findRoleRow(objects, companyField, titleField, company, title) {
  return objects.findIndex(
    (o) => norm(o[companyField]) === norm(company) && norm(o[titleField]) === norm(title)
  );
}

export function isInTracker(trackerRows, company, title) {
  return trackerRows.some((r) => sameRole(r.Company, r.Program, company, title));
}

// ---------------------------------------------------------------------------
// Tracker identity. Every tracker row has a stable Application ID. Rows are
// resolved by Application ID first, then by company + Job ID, then by
// company + title. When company + title matches more than one row, the
// result is ambiguous and the caller must choose - the first row is never
// silently updated. Old CSVs without Application ID / Job ID columns still
// work: exactly one company + title match updates, several matches are
// ambiguous.
// ---------------------------------------------------------------------------

export function trackerRowId(row) {
  return String(row["Application ID"] ?? "").trim();
}

export function trackerRowJobId(row) {
  return String(row["Job ID"] ?? "").trim();
}

export function describeCandidate(row) {
  return {
    applicationId: trackerRowId(row),
    company: String(row.Company ?? "").trim(),
    title: String(row.Program ?? "").trim(),
    jobId: trackerRowJobId(row),
  };
}

export function resolveTrackerRow(rows, criteria = {}) {
  const applicationId = String(criteria.applicationId ?? criteria.application_id ?? "").trim();
  const jobId = String(criteria.jobId ?? criteria.job_id ?? "").trim();
  const company = String(criteria.company ?? "").trim();
  const title = String(criteria.title ?? "").trim();
  if (applicationId) {
    const matches = rows
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => trackerRowId(r) === applicationId);
    if (matches.length === 0) return { status: "not-found", error: "No tracker row has Application ID " + applicationId + "." };
    if (matches.length > 1) {
      return {
        status: "ambiguous",
        error: "More than one tracker row has Application ID " + applicationId + ". Application IDs must be unique; fix the CSV and try again.",
        candidates: matches.map(({ r }) => describeCandidate(r)),
      };
    }
    return { status: "ok", index: matches[0].i };
  }
  const hasJobIdColumn = rows.some((r) => "Job ID" in r);
  if (jobId && company && hasJobIdColumn) {
    const matches = rows
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => norm(r.Company) === norm(company) && trackerRowJobId(r) === jobId);
    if (matches.length === 0) return { status: "not-found", error: "No tracker row matches that company and Job ID." };
    if (matches.length > 1) return { status: "ambiguous", candidates: matches.map(({ r }) => describeCandidate(r)) };
    return { status: "ok", index: matches[0].i };
  }
  if (company && title) {
    const matches = rows
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => sameRole(r.Company, r.Program, company, title));
    if (matches.length === 0) return { status: "not-found", error: "No tracker row matches that company and title." };
    if (matches.length > 1) {
      return {
        status: "ambiguous",
        error: "More than one tracker row matches that company and title. Choose one by Application ID.",
        candidates: matches.map(({ r }) => describeCandidate(r)),
      };
    }
    return { status: "ok", index: matches[0].i };
  }
  return { status: "not-found", error: "An Application ID, or a company and title, is required to identify a tracker row." };
}


// Visible leads: the same filtered set is used for both the Leads count
// and the Leads list, so the number at the top always matches the cards
// below. company_summary rows are summaries, not jobs, and are excluded
// from both. A lead already in the tracker is excluded too.
export function filterVisibleLeads(poolRows, trackerRows) {
  return (poolRows || []).filter((l) => {
    if (norm(l.record_type) === "company_summary") return false;
    if (leadInTracker(trackerRows, l)) return false;
    return true;
  });
}

export function countVisibleLeads(poolRows, trackerRows) {
  return filterVisibleLeads(poolRows, trackerRows).length;
}

// Display value for a statistic whose source file may be missing or
// unreadable: "Unavailable" instead of a misleading zero.
export function formatCount(value, available) {
  return available ? String(value) : "Unavailable";
}

// A lead (job_pool row) is already in the tracker when the Application ID
// matches, or when company + Job ID matches.
export function leadInTracker(trackerRows, lead) {
  const appId = String(lead.application_id ?? "").trim();
  if (appId) return trackerRows.some((r) => trackerRowId(r) === appId);
  const jobId = String(lead.job_id ?? "").trim();
  if (jobId) {
    return trackerRows.some((r) => norm(r.Company) === norm(lead.company) && trackerRowJobId(r) === jobId);
  }
  return false;
}

// ---------------------------------------------------------------------------
// First-run onboarding status. The profile is written first as a draft
// (candidate_profile.draft.json) and only promoted to
// candidate_profile.json after the candidate explicitly confirms the
// summary. A new session must be able to tell the two apart from the
// files alone: a confirmed profile exists, a draft-only profile is
// unconfirmed, neither file means onboarding has not started.
// `files` is an array of filenames present in the private working
// directory (or an object with hasProfile / hasDraft booleans).
// ---------------------------------------------------------------------------

export function getProfileStatus(files) {
  let hasProfile = false;
  let hasDraft = false;
  if (Array.isArray(files)) {
    hasProfile = files.some((f) => String(f).split(/[\\/]/).pop() === "candidate_profile.json");
    hasDraft = files.some((f) => String(f).split(/[\\/]/).pop() === "candidate_profile.draft.json");
  } else if (files && typeof files === "object") {
    hasProfile = Boolean(files.hasProfile || files.candidate_profile_json);
    hasDraft = Boolean(files.hasDraft || files.candidate_profile_draft_json);
  }
  if (hasProfile) return "confirmed";
  if (hasDraft) return "draft";
  return "missing";
}

// ---------------------------------------------------------------------------
// Per-view data availability. Each dashboard view depends only on the
// files it actually reads. A missing file makes only the views that
// depend on it Unavailable; views whose files are intact keep their
// real numbers. `fileStatus` is the per-file map from /api/data:
// { "tracker.csv": { status: "ok" | "missing" | "error" }, ... }.
// A file with no entry is treated as ok (older servers did not report
// per-file status).
// ---------------------------------------------------------------------------

export const VIEW_DEPENDENCIES = {
  Leads: ["job_pool.csv", "tracker.csv"],
  Applied: ["tracker.csv"],
  Pending: ["tracker.csv"],
  Draft: ["tracker.csv"],
  Interview: ["tracker.csv"],
  Rejected: ["tracker.csv"],
  Offer: ["tracker.csv"],
  "Offer received": ["tracker.csv"],
  "Needs review": ["tracker.csv"],
  Queue: ["blocker_queue.csv", "tracker.csv"],
  "Action queue": ["blocker_queue.csv", "tracker.csv"],
  Calendar: ["follow_up.csv"],
  "7-day calendar": ["follow_up.csv"],
};

export function getViewAvailability(view, fileStatus = {}) {
  const deps = VIEW_DEPENDENCIES[view] || ["tracker.csv"];
  const missing = deps.filter((name) => {
    const entry = fileStatus ? fileStatus[name] : undefined;
    return entry && entry.status !== "ok";
  });
  return { available: missing.length === 0, missing };
}

