import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, cpSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  parseCSV, parseCSVObjects, serializeCSV, classifyTrackerRow, classifyTrackerRowDetail,
  countTracker, countPool, pendingSplit, sameRole, isInTracker, upcomingEvents,
  formatLocalDate, parseLocalDate, resolveTrackerRow, leadInTracker,
  filterVisibleLeads, countVisibleLeads, formatCount, getProfileStatus,
  getViewAvailability, actionQueue,
} from "../shared-model.js";
import { snapshot, validateSnapshot, writeCSVAtomic, writeFilesAtomically } from "../csv-store.js";
import { checkRepo, loadMaintainerWords } from "../../scripts/check-public-package.js";
import { createDashboardServer, dataDirFingerprint, TRACKER_HEADER, JOB_POOL_HEADER, FOLLOW_UP_HEADER } from "../server.js";
import { checkHealth } from "../check-health.js";
import { execFileSync, spawn } from "node:child_process";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const MARKER = "FICT-TEST-MARKER";

// --- CSV basics (fictional data only) ---

test("parseCSV handles quoted fields with commas", () => {
  const rows = parseCSV('a,b\n"Example Corp, Inc",hello\n');
  assert.equal(rows[1][0], "Example Corp, Inc");
  assert.equal(rows[1][1], "hello");
});

test("parseCSVObjects maps the header row to objects", () => {
  const objs = parseCSVObjects("company,title\nExample Corp,Example Data Analyst\n");
  assert.equal(objs.length, 1);
  assert.equal(objs[0].company, "Example Corp");
  assert.equal(objs[0].title, "Example Data Analyst");
});

test("serializeCSV round-trips through parseCSV", () => {
  const rows = [["company", "title"], ["Example Corp", "Example Data Analyst"]];
  assert.deepEqual(parseCSV(serializeCSV(rows)), rows);
});

test("writeCSVAtomic writes the file and snapshot validation matches the header", () => {
  const dir = mkdtempSync(join(tmpdir(), "csv-test-"));
  const path = join(dir, "test.csv");
  writeCSVAtomic(path, [["company", "title"], ["Example Corp", "Example Data Analyst"]]);
  assert.equal(readFileSync(path, "utf8").split("\n")[0], "company,title");
  const snap = snapshot(path);
  assert.equal(validateSnapshot(snap, ["company", "title"]), true);
  assert.equal(validateSnapshot(snap, ["company", "other"]), false);
});

test("writeFilesAtomically rolls back when a write fails", () => {
  const dir = mkdtempSync(join(tmpdir(), "csv-test-"));
  const good = join(dir, "good.csv");
  writeFileSync(good, "company,title\nExample Corp,Example Data Analyst\n", "utf8");
  const before = readFileSync(good, "utf8");
  const missingDir = join(dir, "no-such-dir", "bad.csv");
  assert.throws(() => writeFilesAtomically([
    { path: good, rows: [["company", "title"], ["Other Corp", "Other Role"]] },
    { path: missingDir, rows: [["a"], ["b"]] },
  ]));
  assert.equal(readFileSync(good, "utf8"), before);
});

// --- Shared status classification ---

const baseRow = {
  "Application ID": "APP-001", Company: "Example Corp", Program: "Example Data Analyst",
  "Job ID": "FIC-101", "Current Status": "Applied", "Apply Date": "2026-01-15",
  "Interview 1": "", "Interview 2": "", "Offer Date": "", "Reject Date": "",
};
const appliedRow = { ...baseRow };
const offerRow = { ...appliedRow, "Current Status": "Offer", "Offer Date": "2026-02-01" };
const rejectedRow = { ...appliedRow, "Current Status": "Rejected", "Reject Date": "2026-01-20" };
const interviewRow = { ...appliedRow, "Current Status": "Interview", "Interview 1": "2026-01-22" };

test("classifyTrackerRow uses status and date columns", () => {
  assert.equal(classifyTrackerRow(appliedRow), "Applied");
  assert.equal(classifyTrackerRow(offerRow), "Offer");
  assert.equal(classifyTrackerRow(rejectedRow), "Rejected");
  assert.equal(classifyTrackerRow(interviewRow), "Interview");
});

test("classifyTrackerRow never counts Saved, Draft, or Blocked as Applied", () => {
  assert.equal(classifyTrackerRow({ ...baseRow, "Current Status": "Saved" }), "Saved");
  assert.equal(classifyTrackerRow({ ...baseRow, "Current Status": "Draft" }), "Draft");
  assert.equal(classifyTrackerRow({ ...baseRow, "Current Status": "Blocked" }), "Blocked");
  assert.equal(classifyTrackerRow({ ...baseRow, "Current Status": "", "Apply Date": "" }), "Pending");
  assert.equal(classifyTrackerRow({ ...baseRow, "Current Status": "Pending" }), "Pending");
  assert.equal(classifyTrackerRow({ ...baseRow, "Current Status": "Needs user" }), "Needs user");
});

test("classifyTrackerRow keeps an unknown status and marks it Needs review", () => {
  const row = { ...baseRow, "Current Status": "On Hold - XYZ" };
  assert.equal(classifyTrackerRow(row), "Needs review");
  const detail = classifyTrackerRowDetail(row);
  assert.equal(detail.category, "Needs review");
  assert.equal(detail.label, "On Hold - XYZ");
});

test("countTracker counts each kind once, including Draft and Needs review", () => {
  const counts = countTracker([
    appliedRow, offerRow, rejectedRow, interviewRow,
    { ...baseRow, "Current Status": "Draft" },
    { ...baseRow, "Current Status": "On Hold - XYZ" },
  ]);
  assert.equal(counts.applied, 1);
  assert.equal(counts.offer, 1);
  assert.equal(counts.rejected, 1);
  assert.equal(counts.interview, 1);
  assert.equal(counts.draft, 1);
  assert.equal(counts.needsReview, 1);
  assert.equal(counts.total, 6);
});

test("countPool excludes company_summary rows", () => {
  const counts = countPool([
    { company: "Example Corp", title: "Example Data Analyst", status: "Submitted", record_type: "" },
    { company: "Example Corp", title: "", status: "Submitted", record_type: "company_summary" },
  ]);
  assert.equal(counts.applied, 1);
  assert.equal(counts.total, 1);
});

test("sameRole and isInTracker match company plus title, case-insensitive", () => {
  assert.equal(sameRole("Example Corp", "Example Data Analyst", "example corp", "Example Data Analyst"), true);
  assert.equal(isInTracker([appliedRow], "Example Corp", "Example Data Analyst"), true);
  assert.equal(isInTracker([appliedRow], "Example Corp", "Other Role"), false);
});

test("pendingSplit separates confirmed-open from unclear", () => {
  const split = pendingSplit([
    { status: "Pending", cohort_match_status: "confirmed open", record_type: "" },
    { status: "Pending", cohort_match_status: "", record_type: "" },
    { status: "Submitted", cohort_match_status: "confirmed open", record_type: "" },
  ]);
  assert.equal(split.confirmed.length, 1);
  assert.equal(split.unclear.length, 1);
});

// --- Round 4: a Blocked tracker row must reach the Action queue ---
// The page used to filter the tracker to Pending / Needs user only, so
// a Blocked row with no separate blocker_queue.csv entry vanished from
// the queue and the page could say "No open blockers." The queue is
// the shared actionQueue() helper: blocker rows plus Pending, Needs
// user, and Blocked tracker rows.

test("actionQueue keeps a Blocked tracker row with an empty blocker table, and excludes Draft and Applied", () => {
  const blockedRow = { ...baseRow, "Current Status": "Blocked", Notes: "Waiting on the hiring manager" };
  const queue = actionQueue([], [blockedRow]);
  assert.equal(queue.length, 1);
  assert.equal(queue[0].company, "Example Corp");
  assert.equal(queue[0].title, "Example Data Analyst");
  assert.equal(queue[0].detail, "Waiting on the hiring manager");
  // The dashboard filters tracker rows to Pending / Needs user /
  // Blocked before calling actionQueue; actionQueue itself only
  // combines what it is given, so the filter is tested here too.
  const allRows = [
    { ...baseRow, "Current Status": "Pending" },
    { ...baseRow, "Current Status": "Needs user" },
    blockedRow,
    { ...baseRow, "Current Status": "Draft" },
    { ...baseRow, "Current Status": "Applied" },
  ];
  const eligible = allRows.filter((r) => ["Pending", "Needs user", "Blocked"].includes(classifyTrackerRow(r)));
  assert.equal(eligible.length, 3);
  const mixed = actionQueue(
    [{ application_id: "APP-009", company: "Other Corp", title: "Other Role", job_id: "FIC-009", blocker: "Portal is down", needs_user: "true" }],
    eligible
  );
  assert.equal(mixed.length, 4, "one blocker row plus Pending, Needs user, and Blocked tracker rows");
  assert.equal(mixed[0].kind, "blocker");
  assert.equal(mixed[0].needsUser, "true");
  assert.deepEqual(mixed.slice(1).map((i) => i.detail), ["Pending", "Needs user", "Waiting on the hiring manager"]);
});

// --- Local calendar days ---

test("formatLocalDate uses the local date, not UTC", () => {
  // 21:00 local time on 7 Dec must stay 7 Dec, even where UTC has rolled over.
  assert.equal(formatLocalDate(new Date(2026, 11, 7, 21, 0, 0)), "2026-12-07");
  assert.equal(parseLocalDate("2026-12-07").getDate(), 7);
});

test("upcomingEvents includes today and day 7, excludes day 8", () => {
  const now = new Date(2026, 11, 7, 9, 0, 0);
  const events = upcomingEvents([
    { date: "2026-12-07", company: "Example Corp", title: "Example Data Analyst", event: "Today" },
    { date: "2026-12-14", company: "Example Corp", title: "Example Data Analyst", event: "Day 7" },
    { date: "2026-12-15", company: "Example Corp", title: "Example Data Analyst", event: "Day 8" },
    { date: "2026-12-06", company: "Example Corp", title: "Example Data Analyst", event: "Yesterday" },
  ], 7, now);
  assert.deepEqual(events.map((e) => e.event), ["Today", "Day 7"]);
});

// --- Tracker identity resolution ---

function twoSameNameRows() {
  return [
    { ...baseRow, "Application ID": "APP-001", "Job ID": "FIC-101", "Current Status": "Draft" },
    { ...baseRow, "Application ID": "APP-002", "Job ID": "FIC-102", "Current Status": "Draft" },
  ];
}

test("resolveTrackerRow prefers Application ID over company plus title", () => {
  const rows = twoSameNameRows();
  assert.equal(resolveTrackerRow(rows, { applicationId: "APP-002" }).index, 1);
  assert.equal(resolveTrackerRow(rows, { company: "Example Corp", jobId: "FIC-101" }).index, 0);
});

test("resolveTrackerRow returns ambiguous for same company plus title with no ID", () => {
  const rows = twoSameNameRows();
  const result = resolveTrackerRow(rows, { company: "Example Corp", title: "Example Data Analyst" });
  assert.equal(result.status, "ambiguous");
  assert.equal(result.candidates.length, 2);
  assert.deepEqual(result.candidates.map((c) => c.jobId), ["FIC-101", "FIC-102"]);
});

test("resolveTrackerRow on an old-format CSV updates one match and flags several", () => {
  const oldRows = [
    { Company: "Example Corp", Program: "Example Data Analyst", "Current Status": "Draft" },
  ];
  assert.equal(resolveTrackerRow(oldRows, { company: "Example Corp", title: "Example Data Analyst" }).status, "ok");
  const oldTwo = [...oldRows, { Company: "Example Corp", Program: "Example Data Analyst", "Current Status": "Draft" }];
  const result = resolveTrackerRow(oldTwo, { company: "Example Corp", title: "Example Data Analyst" });
  assert.equal(result.status, "ambiguous");
  assert.equal(result.candidates.length, 2);
});

test("leadInTracker links by Application ID and by company plus Job ID", () => {
  const rows = twoSameNameRows();
  assert.equal(leadInTracker(rows, { application_id: "APP-002", company: "Example Corp", job_id: "FIC-102" }), true);
  assert.equal(leadInTracker(rows, { application_id: "", company: "Example Corp", job_id: "FIC-101" }), true);
  assert.equal(leadInTracker(rows, { application_id: "", company: "Example Corp", job_id: "FIC-999" }), false);
});

// --- Public-package checker ---

test("clean repo passes the public-package check", () => {
  assert.deepEqual(checkRepo(REPO_ROOT), []);
});

test("loadMaintainerWords returns empty when the local file is absent", () => {
  assert.deepEqual(loadMaintainerWords(REPO_ROOT), []);
});

test("a tracker CSV with a data row fails", () => {
  const dir = mkdtempSync(join(tmpdir(), "check-test-"));
  cpSync(REPO_ROOT, dir, { recursive: true });
  writeFileSync(
    join(dir, "dashboard", "tracker.csv"),
    TRACKER_HEADER.join(",") + "\nAPP-001,Technology,Example Corp,Example Data Analyst,Remote,FIC-101,2026-01-15,,,,,,,Example note,Agent,Applied,2026-01-15,\n",
    "utf8"
  );
  const errors = checkRepo(dir);
  assert.ok(errors.some((e) => e.includes("dashboard/tracker.csv")));
});

test("a filled personal template file fails", () => {
  const dir = mkdtempSync(join(tmpdir(), "check-test-"));
  cpSync(REPO_ROOT, dir, { recursive: true });
  writeFileSync(join(dir, "candidate_profile.json"), "{}\n", "utf8");
  const errors = checkRepo(dir);
  assert.ok(errors.some((e) => e.includes("candidate_profile.json")));
});

function copyRepoWithMarker(targetRelPath) {
  const dir = mkdtempSync(join(tmpdir(), "check-test-"));
  cpSync(REPO_ROOT, dir, { recursive: true });
  writeFileSync(join(dir, ".maintainer-sensitive-words.txt"), MARKER + "\n", "utf8");
  const target = join(dir, targetRelPath);
  writeFileSync(target, readFileSync(target, "utf8") + "\n// " + MARKER + "\n", "utf8");
  return dir;
}

test("checker detects a maintainer word in ordinary source", () => {
  const dir = copyRepoWithMarker("README.md");
  const errors = checkRepo(dir);
  assert.ok(errors.some((e) => e.includes("README.md")), JSON.stringify(errors));
});

test("checker detects a maintainer word in a script", () => {
  const dir = copyRepoWithMarker("scripts/check-public-package.js");
  const errors = checkRepo(dir);
  assert.ok(errors.some((e) => e.includes("scripts/check-public-package.js")), JSON.stringify(errors));
});

test("checker detects a maintainer word in a test", () => {
  const dir = copyRepoWithMarker("dashboard/tests/app.test.js");
  const errors = checkRepo(dir);
  assert.ok(errors.some((e) => e.includes("dashboard/tests/app.test.js")), JSON.stringify(errors));
});

test("checker does not flag the fictional marker without a maintainer file", () => {
  // The marker string appears in this test file itself. Without a
  // maintainer-words file the checker must not flag it: the checker
  // contains no personal words of its own.
  assert.deepEqual(checkRepo(REPO_ROOT), []);
});

// --- Live server against temporary directories ---

function writeTempDashboard(files) {
  const dir = mkdtempSync(join(tmpdir(), "dash-test-"));
  const dash = join(dir, "dashboard");
  mkdirSync(dash, { recursive: true });
  const defaults = {
    "tracker.csv": TRACKER_HEADER.join(",") + "\n",
    "job_pool.csv": JOB_POOL_HEADER.join(",") + "\n",
    "application_log.csv": "application_id,date,company,title,job_id,status,notes\n",
    "blocker_queue.csv": "application_id,date,company,title,job_id,blocker,needs_user\n",
    "follow_up.csv": FOLLOW_UP_HEADER.join(",") + "\n",
  };
  for (const [name, content] of Object.entries({ ...defaults, ...files })) {
    writeFileSync(join(dash, name), content, "utf8");
  }
  return dash;
}

async function startTempServer(dashDir) {
  const server = createDashboardServer(dashDir);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  return { server, base: `http://127.0.0.1:${port}` };
}

function trackerRow(appId, jobId, status, extra = {}) {
  const values = {
    "Application ID": appId, Industry: "Technology", Company: "Example Corp",
    Program: "Example Data Analyst", Position: "Remote", "Job ID": jobId,
    "Apply Date": "", "Interview 1": "", "Interview 2": "", OT: "",
    "Video Interview": "", "Offer Date": "", "Reject Date": "", Notes: "",
    Source: "Agent", "Current Status": status, "Last Email Update": "", "Email Message ID": "",
    ...extra,
  };
  return TRACKER_HEADER.map((h) => values[h] ?? "").join(",");
}

async function postJson(base, path, body) {
  const res = await fetch(base + path, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

test("server binds to 127.0.0.1 and /api/health identifies this dashboard", async () => {
  const dash = writeTempDashboard({});
  const { server, base } = await startTempServer(dash);
  try {
    assert.equal(server.address().address, "127.0.0.1");
    const res = await fetch(base + "/api/health");
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.service, "job-application-dashboard");
    assert.equal(body.host, "127.0.0.1");
    assert.equal(typeof body.dataDirFingerprint, "string");
    assert.ok(body.dataDirFingerprint.length > 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("server /api/data reports a missing CSV file by name", async () => {
  const dash = writeTempDashboard({});
  rmSync(join(dash, "blocker_queue.csv"));
  const { server, base } = await startTempServer(dash);
  try {
    const res = await fetch(base + "/api/data");
    const body = await res.json();
    assert.equal(body.files["blocker_queue.csv"].status, "missing");
    assert.ok(body.files["blocker_queue.csv"].error.includes("blocker_queue.csv"));
    assert.deepEqual(body.data["blocker_queue.csv"], []);
    assert.equal(body.files["tracker.csv"].status, "ok");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("outcome by Application ID updates only that row", async () => {
  const header = TRACKER_HEADER.join(",") + "\n";
  const dash = writeTempDashboard({
    "tracker.csv": header + trackerRow("APP-001", "FIC-101", "Draft") + "\n" + trackerRow("APP-002", "FIC-102", "Draft") + "\n",
  });
  const { server, base } = await startTempServer(dash);
  try {
    const { status } = await postJson(base, "/api/outcome", {
      applicationId: "APP-002", company: "Example Corp", title: "Example Data Analyst", status: "Rejected",
    });
    assert.equal(status, 200);
    const text = readFileSync(join(dash, "tracker.csv"), "utf8");
    const lines = text.trim().split("\n");
    assert.ok(lines[1].includes("APP-001") && lines[1].includes("Draft"));
    assert.ok(lines[2].includes("APP-002") && lines[2].includes("Rejected"));
    assert.ok(lines[2].includes(formatLocalDate(new Date())));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("outcome on an old-format CSV with two same-name rows returns ambiguous", async () => {
  const oldHeader = "Industry,Company,Program,Position,Apply Date,Interview 1,Interview 2,OT,Video Interview,Offer Date,Reject Date,Notes,Source,Current Status,Last Email Update,Email Message ID\n";
  const row = "Technology,Example Corp,Example Data Analyst,Remote,,,,,,,,,Agent,Draft,,\n";
  const dash = writeTempDashboard({ "tracker.csv": oldHeader + row + row });
  const { server, base } = await startTempServer(dash);
  try {
    const { status, body } = await postJson(base, "/api/outcome", {
      company: "Example Corp", title: "Example Data Analyst", status: "Rejected",
    });
    assert.equal(status, 409);
    assert.equal(body.candidates.length, 2);
    const text = readFileSync(join(dash, "tracker.csv"), "utf8");
    assert.ok(!text.includes("Rejected"));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("adding a calendar event does not change the application status", async () => {
  const header = TRACKER_HEADER.join(",") + "\n";
  const today = formatLocalDate(new Date());
  const dash = writeTempDashboard({
    "tracker.csv": header + trackerRow("APP-001", "FIC-101", "Draft") + "\n",
  });
  const { server, base } = await startTempServer(dash);
  try {
    const { status } = await postJson(base, "/api/event", {
      applicationId: "APP-001", date: today, company: "Example Corp",
      title: "Example Data Analyst", event: "Reminder",
    });
    assert.equal(status, 200);
    const tracker = readFileSync(join(dash, "tracker.csv"), "utf8");
    assert.ok(tracker.includes("Draft"));
    assert.ok(!tracker.includes("Applied"));
    const follow = readFileSync(join(dash, "follow_up.csv"), "utf8");
    assert.ok(follow.includes("APP-001") && follow.includes(today) && follow.includes("Reminder"));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

// --- Round 4: an event must not report success when its column is missing ---
// A follow_up.csv whose header lacks `event` used to get 200 ok:true
// while rowsToTable() silently dropped the event text, so the user
// believed an interview was recorded and it was not. The server must
// refuse before writing anything, name the missing column, and leave
// both files unchanged - including when the same request also carries
// a stage change, which must not be applied either.

test("event is refused, naming the missing column, when follow_up.csv lacks the event column", async () => {
  const header = TRACKER_HEADER.join(",") + "\n";
  const today = formatLocalDate(new Date());
  const dash = writeTempDashboard({
    "tracker.csv": header + trackerRow("APP-001", "FIC-101", "Draft") + "\n",
    "follow_up.csv": "application_id,date,company,title,job_id,notes\n",
  });
  const { server, base } = await startTempServer(dash);
  try {
    const beforeFollow = readFileSync(join(dash, "follow_up.csv"), "utf8");
    const beforeTracker = readFileSync(join(dash, "tracker.csv"), "utf8");
    const { status, body } = await postJson(base, "/api/event", {
      applicationId: "APP-001", date: today, company: "Example Corp",
      title: "Example Data Analyst", event: "Interview",
      newStatus: "Interview", basis: "Interview invitation received",
    });
    assert.equal(status, 400);
    assert.ok(String(body.error || "").includes("event"), "the error must name the missing column, got: " + JSON.stringify(body));
    assert.deepEqual(body.missingColumns, ["event"]);
    assert.equal(readFileSync(join(dash, "follow_up.csv"), "utf8"), beforeFollow, "the follow-up file must be left unchanged");
    assert.equal(readFileSync(join(dash, "tracker.csv"), "utf8"), beforeTracker, "the stage change must not be applied either");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("event with a stage change but no basis is refused, with a basis it applies", async () => {  const header = TRACKER_HEADER.join(",") + "\n";
  const today = formatLocalDate(new Date());
  const dash = writeTempDashboard({
    "tracker.csv": header + trackerRow("APP-001", "FIC-101", "Draft") + "\n",
  });
  const { server, base } = await startTempServer(dash);
  try {
    const refused = await postJson(base, "/api/event", {
      applicationId: "APP-001", date: today, company: "Example Corp",
      title: "Example Data Analyst", event: "Reminder", newStatus: "Applied",
    });
    assert.equal(refused.status, 400);
    assert.ok(readFileSync(join(dash, "tracker.csv"), "utf8").includes("Draft"));
    const allowed = await postJson(base, "/api/event", {
      applicationId: "APP-001", date: today, company: "Example Corp",
      title: "Example Data Analyst", event: "Submitted", newStatus: "Submitted",
      basis: "Confirmation email received",
    });
    assert.equal(allowed.status, 200);
    assert.ok(readFileSync(join(dash, "tracker.csv"), "utf8").includes("Submitted"));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("outcome from Interview records Offer and the row stays Offer on re-read", async () => {
  const header = TRACKER_HEADER.join(",") + "\n";
  const dash = writeTempDashboard({
    "tracker.csv": header + trackerRow("APP-001", "FIC-101", "Interview", { "Interview 1": "2026-01-22" }) + "\n",
  });
  const { server, base } = await startTempServer(dash);
  try {
    const { status } = await postJson(base, "/api/outcome", {
      applicationId: "APP-001", company: "Example Corp", title: "Example Data Analyst", status: "Offer",
    });
    assert.equal(status, 200);
    const data = await (await fetch(base + "/api/data")).json();
    const row = data.data["tracker.csv"][0];
    assert.equal(row["Current Status"], "Offer");
    assert.equal(row["Offer Date"], formatLocalDate(new Date()));
    assert.equal(row["Interview 1"], "2026-01-22");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

// --- Split: shared model is browser-safe ---

test("shared-model.js contains no Node imports, so the browser can load it", () => {
  const text = readFileSync(join(REPO_ROOT, "dashboard", "shared-model.js"), "utf8");
  assert.ok(!/from\s+["']node:/.test(text), "shared-model must not import node: modules");
  assert.ok(!/\bprocess\./.test(text), "shared-model must not use process");
  assert.ok(!/require\(/.test(text), "shared-model must not use require");
  assert.ok(text.includes("export function classifyTrackerRow"));
  assert.ok(text.includes("export function filterVisibleLeads"));
});

test("dashboard.html imports shared-model.js, never dashboard-model.js", () => {
  const html = readFileSync(join(REPO_ROOT, "dashboard", "dashboard.html"), "utf8");
  assert.ok(html.includes('"./shared-model.js"'), "page must import the browser-safe module");
  assert.ok(!html.includes('"./dashboard-model.js"'), "page must not import the Node wrapper");
  assert.ok(html.includes("data-job-id"), "outcome buttons must carry the Job ID");
  assert.ok(html.includes("Unavailable"), "missing files must show Unavailable, not zero");
});

// --- Duplicate Application ID ---

test("resolveTrackerRow returns ambiguous for a duplicate Application ID even with a Job ID", () => {
  const rows = [
    { ...baseRow, "Application ID": "APP-001", "Job ID": "FIC-101", "Current Status": "Draft" },
    { ...baseRow, "Application ID": "APP-001", "Job ID": "FIC-102", "Current Status": "Draft" },
  ];
  const result = resolveTrackerRow(rows, { applicationId: "APP-001", jobId: "FIC-102" });
  assert.equal(result.status, "ambiguous");
  assert.equal(result.candidates.length, 2);
});

test("outcome with a duplicate Application ID returns 409 and leaves data unchanged", async () => {
  const header = TRACKER_HEADER.join(",") + "\n";
  const dash = writeTempDashboard({
    "tracker.csv": header + trackerRow("APP-001", "FIC-101", "Draft") + "\n" + trackerRow("APP-001", "FIC-102", "Draft") + "\n",
  });
  const { server, base } = await startTempServer(dash);
  try {
    const before = readFileSync(join(dash, "tracker.csv"), "utf8");
    const { status, body } = await postJson(base, "/api/outcome", {
      applicationId: "APP-001", jobId: "FIC-102", company: "Example Corp",
      title: "Example Data Analyst", status: "Rejected",
    });
    assert.equal(status, 409);
    assert.equal(body.candidates.length, 2);
    assert.equal(readFileSync(join(dash, "tracker.csv"), "utf8"), before);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("outcome by Job ID without an Application ID resolves the right row", async () => {
  const header = TRACKER_HEADER.join(",") + "\n";
  const dash = writeTempDashboard({
    "tracker.csv": header + trackerRow("APP-001", "FIC-101", "Draft") + "\n" + trackerRow("APP-002", "FIC-102", "Draft") + "\n",
  });
  const { server, base } = await startTempServer(dash);
  try {
    const { status } = await postJson(base, "/api/outcome", {
      jobId: "FIC-102", company: "Example Corp", title: "Example Data Analyst", status: "Interview",
    });
    assert.equal(status, 200);
    const text = readFileSync(join(dash, "tracker.csv"), "utf8");
    const lines = text.trim().split("\n");
    assert.ok(lines[1].includes("Draft"));
    assert.ok(lines[2].includes("Interview"));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

// --- Calendar canonical values ---

test("event with a wrong supplied title is saved with the tracker row canonical values", async () => {
  const header = TRACKER_HEADER.join(",") + "\n";
  const today = formatLocalDate(new Date());
  const dash = writeTempDashboard({
    "tracker.csv": header + trackerRow("APP-001", "FIC-101", "Draft") + "\n",
  });
  const { server, base } = await startTempServer(dash);
  try {
    const { status, body } = await postJson(base, "/api/event", {
      applicationId: "APP-001", date: today, company: "Wrong Corp",
      title: "Wrong Title", event: "Reminder",
    });
    assert.equal(status, 200);
    assert.equal(body.company, "Example Corp");
    assert.equal(body.title, "Example Data Analyst");
    assert.equal(body.jobId, "FIC-101");
    assert.equal(body.suppliedDiffersFromTracker, true);
    const follow = readFileSync(join(dash, "follow_up.csv"), "utf8");
    assert.ok(follow.includes("Example Corp") && follow.includes("Example Data Analyst") && follow.includes("FIC-101"));
    assert.ok(!follow.includes("Wrong Corp") && !follow.includes("Wrong Title"));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

// --- Stats match the list ---

test("filterVisibleLeads excludes company_summary from both the count and the list", () => {
  const pool = [
    { company: "Example Corp", title: "Example Data Analyst", record_type: "" },
    { company: "Example Corp", title: "", record_type: "company_summary" },
    { company: "Other Corp", title: "Other Role", record_type: "" },
  ];
  const visible = filterVisibleLeads(pool, []);
  assert.equal(visible.length, 2);
  assert.equal(countVisibleLeads(pool, []), 2);
  assert.ok(visible.every((l) => l.record_type !== "company_summary"));
});

test("formatCount shows Unavailable when the source file is not available", () => {
  assert.equal(formatCount(0, true), "0");
  assert.equal(formatCount(3, true), "3");
  assert.equal(formatCount(0, false), "Unavailable");
  assert.equal(formatCount(3, false), "Unavailable");
});

// --- Directory fingerprint and launcher health check ---

test("dataDirFingerprint is 16 hex chars, stable per directory, different per directory", () => {
  const a = mkdtempSync(join(tmpdir(), "fp-a-"));
  const b = mkdtempSync(join(tmpdir(), "fp-b-"));
  const fa1 = dataDirFingerprint(a);
  const fa2 = dataDirFingerprint(a);
  const fb = dataDirFingerprint(b);
  assert.match(fa1, /^[0-9a-f]{16}$/);
  assert.equal(fa1, fa2);
  assert.notEqual(fa1, fb);
});

test("checkHealth: no server is code 1, same directory is code 0, other directory is code 2", async () => {
  const dashA = writeTempDashboard({});
  const dashB = writeTempDashboard({});
  assert.equal((await checkHealth(dashA)).code, 1);
  const { server, base } = await startTempServer(dashA);
  const port = Number(new URL(base).port);
  try {
    assert.equal((await checkHealth(dashA, port)).code, 0);
    const other = await checkHealth(dashB, port);
    assert.equal(other.code, 2);
    assert.ok(other.message.includes("8420"));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
  assert.equal((await checkHealth(dashA)).code, 1);
});

// --- Round 4: check-health.js CLI entry from a directory with a space ---
// The old entry check compared import.meta.url with a hand-built
// `file://${process.argv[1]}` string. From a path with a space the URL
// encodes it as %20, the comparison never matched, the script silently
// did nothing and exited 0 - which every launcher reads as "this
// dashboard is already running". These tests exercise the real CLI
// entry point (spawned node), not just the exported checkHealth()
// function, from a directory whose path contains a space.

test("check-health.js CLI from a spaced directory returns 1 with no server, 0 for its own running server", async () => {
  // Run the CLI with async spawn, not spawnSync: spawnSync blocks this
  // process's event loop, and the test server runs in this same process,
  // so it could never answer the child's health request while we wait.
  // (A real launcher is a separate process, so it never hits this.)
  const runCli = (args) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { encoding: "utf8" });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => { stdout += d; });
    child.stderr.on("data", (d) => { stderr += d; });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
  const work = mkdtempSync(join(tmpdir(), "Job Hunt Test-"));
  const dash = join(work, "dashboard");
  cpSync(join(REPO_ROOT, "dashboard"), dash, { recursive: true });
  const script = join(dash, "check-health.js");
  try {
    const none = await runCli([script, dash]);
    assert.equal(none.status, 1, "no server must be exit 1, not a silent 0; stdout=" + JSON.stringify(none.stdout) + " stderr=" + JSON.stringify(none.stderr));
    assert.ok((none.stderr || "").includes("No service is answering"), "the spaced-path run must print its check result, got: " + JSON.stringify(none.stderr));
    const { server, base } = await startTempServer(dash);
    const port = Number(new URL(base).port);
    try {
      const same = await runCli([script, dash, String(port)]);
      assert.equal(same.status, 0, "its own running server must be exit 0; stdout=" + JSON.stringify(same.stdout) + " stderr=" + JSON.stringify(same.stderr));
      assert.ok((same.stdout || "").includes("running dashboard"), "the spaced-path run must confirm the running dashboard, got: " + JSON.stringify(same.stdout));
      const otherWork = mkdtempSync(join(tmpdir(), "Job Hunt Test-"));
      const otherDash = join(otherWork, "dashboard");
      cpSync(join(REPO_ROOT, "dashboard"), otherDash, { recursive: true });
      try {
        const conflict = await runCli([join(otherDash, "check-health.js"), otherDash, String(port)]);
        assert.equal(conflict.status, 2, "a different spaced dashboard on the same port must be exit 2; stdout=" + JSON.stringify(conflict.stdout) + " stderr=" + JSON.stringify(conflict.stderr));
      } finally {
        rmSync(otherWork, { recursive: true, force: true });
      }
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test("launcher scripts verify service name and directory fingerprint, not a fixed string", () => {
  for (const rel of ["dashboard/start-dashboard.sh", "dashboard/start-dashboard.bat", "Start-Dashboard.cmd"]) {
    const text = readFileSync(join(REPO_ROOT, rel), "utf8");
    assert.ok(text.includes("check-health.js"), rel + " must use check-health.js");
    assert.ok(text.includes("different dashboard"), rel + " must warn about a different dashboard on the port");
  }
  const sh = readFileSync(join(REPO_ROOT, "dashboard", "start-dashboard.sh"), "utf8");
  assert.ok(!sh.includes('grep -q "job-application-dashboard"'), "sh launcher must not rely on a fixed-string grep alone");
});

// --- Onboarding and change-confirmation rules are present ---

test("onboarding and change-confirmation rules are present in SKILL, README, and references", () => {
  const skill = readFileSync(join(REPO_ROOT, "SKILL.md"), "utf8");
  assert.ok(skill.includes("## 0. First-run onboarding - mandatory, before anything else"));
  assert.ok(skill.toLowerCase().includes("do not search for jobs, do not verify postings, do not build resumes, do not apply"));
  assert.ok(skill.includes("show the filled profile back to the candidate as a summary"));
  assert.ok(skill.includes("## 0b. When the user proposes a change or correction"));
  assert.ok(skill.includes("add it to the skill permanently, apply it only for this run, or do not add it"));
  const readme = readFileSync(join(REPO_ROOT, "README.md"), "utf8");
  assert.ok(readme.includes("## Send this to your AI"));
  assert.ok(readme.includes("First ask me the onboarding questions"));
  assert.ok(readme.includes("If you propose a change or correct the workflow"));
  const refs = readFileSync(join(REPO_ROOT, "references", "discovery-workflow-safety.md"), "utf8");
  assert.ok(refs.includes("## When the user proposes a change or correction"));
  const profile = JSON.parse(readFileSync(join(REPO_ROOT, "templates", "candidate_profile.template.json"), "utf8"));
  for (const field of ["target_job_types", "preferred_locations", "work_mode", "education", "work_experience", "skills", "availability", "work_authorization_by_region", "salary_expectation", "sorting_preference", "freshness_window_days"]) {
    assert.ok(field in profile, "candidate_profile.template.json is missing " + field);
  }
  assert.deepEqual(profile.target_job_types, []);
  assert.deepEqual(profile.education, []);
});

// --- Round 3: explicit status wins over history dates ---

test("classifyTrackerRow lets an explicit status win over history dates", () => {
  // A mistaken Offer corrected to Rejected: Offer Date is kept as
  // history, but the row must count as Rejected, not Offer.
  assert.equal(classifyTrackerRow({ ...baseRow, "Current Status": "Rejected", "Offer Date": "2026-02-01", "Reject Date": "2026-02-05" }), "Rejected");
  assert.equal(classifyTrackerRow({ ...baseRow, "Current Status": "Offer", "Offer Date": "2026-02-01", "Reject Date": "2026-01-20" }), "Offer");
  assert.equal(classifyTrackerRow({ ...baseRow, "Current Status": "Interview", "Offer Date": "2026-02-01" }), "Interview");
  assert.equal(classifyTrackerRow({ ...baseRow, "Current Status": "Applied", "Offer Date": "2026-02-01" }), "Applied");
});

test("classifyTrackerRow infers from dates only when Current Status is empty", () => {
  const empty = { ...baseRow, "Current Status": "" };
  assert.equal(classifyTrackerRow({ ...empty, "Offer Date": "2026-02-01" }), "Offer");
  assert.equal(classifyTrackerRow({ ...empty, "Reject Date": "2026-01-20" }), "Rejected");
  assert.equal(classifyTrackerRow({ ...empty, "Interview 1": "2026-01-22" }), "Interview");
  assert.equal(classifyTrackerRow({ ...empty, "Apply Date": "2026-01-15" }), "Applied");
  assert.equal(classifyTrackerRow({ ...empty, "Apply Date": "" }), "Pending");
  // Offer Date beats Reject Date only in the empty-status inference.
  assert.equal(classifyTrackerRow({ ...empty, "Offer Date": "2026-02-01", "Reject Date": "2026-02-05" }), "Offer");
});

// --- Round 3: draft profile before confirmation ---

test("getProfileStatus distinguishes missing, draft, and confirmed", () => {
  assert.equal(getProfileStatus([]), "missing");
  assert.equal(getProfileStatus(["candidate_profile.draft.json"]), "draft");
  assert.equal(getProfileStatus(["candidate_profile.json"]), "confirmed");
  assert.equal(getProfileStatus(["candidate_profile.draft.json", "candidate_profile.json"]), "confirmed");
  assert.equal(getProfileStatus(["other-file.txt"]), "missing");
  assert.equal(getProfileStatus({ hasDraft: true }), "draft");
  assert.equal(getProfileStatus({ hasProfile: true, hasDraft: true }), "confirmed");
  assert.equal(getProfileStatus({}), "missing");
});

test("a filled draft profile file fails the public-package check", () => {
  const dir = mkdtempSync(join(tmpdir(), "check-test-"));
  cpSync(REPO_ROOT, dir, { recursive: true });
  writeFileSync(join(dir, "candidate_profile.draft.json"), "{}\n", "utf8");
  const errors = checkRepo(dir);
  assert.ok(errors.some((e) => e.includes("candidate_profile.draft.json")), JSON.stringify(errors));
});

// --- Round 3: per-view missing-file availability ---

test("getViewAvailability depends only on the files each view reads", () => {
  const onlyFollowUpMissing = {
    "tracker.csv": { status: "ok" },
    "job_pool.csv": { status: "ok" },
    "blocker_queue.csv": { status: "ok" },
    "follow_up.csv": { status: "missing", error: "Data file is missing: follow_up.csv" },
  };
  assert.deepEqual(getViewAvailability("Calendar", onlyFollowUpMissing), { available: false, missing: ["follow_up.csv"] });
  assert.deepEqual(getViewAvailability("Offer", onlyFollowUpMissing), { available: true, missing: [] });
  assert.deepEqual(getViewAvailability("Applied", onlyFollowUpMissing), { available: true, missing: [] });
  assert.deepEqual(getViewAvailability("Leads", onlyFollowUpMissing), { available: true, missing: [] });
  assert.deepEqual(getViewAvailability("Queue", onlyFollowUpMissing), { available: true, missing: [] });
  const trackerMissing = {
    "tracker.csv": { status: "missing", error: "Data file is missing: tracker.csv" },
    "job_pool.csv": { status: "ok" },
    "blocker_queue.csv": { status: "ok" },
    "follow_up.csv": { status: "ok" },
  };
  assert.deepEqual(getViewAvailability("Offer", trackerMissing), { available: false, missing: ["tracker.csv"] });
  assert.deepEqual(getViewAvailability("Applied", trackerMissing), { available: false, missing: ["tracker.csv"] });
  assert.deepEqual(getViewAvailability("Leads", trackerMissing), { available: false, missing: ["tracker.csv"] });
  assert.deepEqual(getViewAvailability("Calendar", trackerMissing), { available: true, missing: [] });
  assert.deepEqual(getViewAvailability("Queue", trackerMissing), { available: false, missing: ["tracker.csv"] });
  assert.deepEqual(getViewAvailability("Calendar", {}), { available: true, missing: [] });
});

test("server /api/data with only follow_up.csv missing keeps tracker ok", async () => {
  const dash = writeTempDashboard({});
  rmSync(join(dash, "follow_up.csv"));
  const { server, base } = await startTempServer(dash);
  try {
    const body = await (await fetch(base + "/api/data")).json();
    assert.equal(body.files["follow_up.csv"].status, "missing");
    assert.ok(body.files["follow_up.csv"].error.includes("follow_up.csv"));
    assert.equal(body.files["tracker.csv"].status, "ok");
    assert.equal(body.files["job_pool.csv"].status, "ok");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

// --- Round 3: Interview -> Offer -> Rejected, history preserved ---

test("outcome Interview -> Offer -> Rejected keeps Offer Date but counts as Rejected", async () => {
  const header = TRACKER_HEADER.join(",") + "\n";
  const dash = writeTempDashboard({
    "tracker.csv": header + trackerRow("APP-001", "FIC-101", "Interview", { "Interview 1": "2026-01-22" }) + "\n",
  });
  const { server, base } = await startTempServer(dash);
  try {
    const offer = await postJson(base, "/api/outcome", {
      applicationId: "APP-001", company: "Example Corp", title: "Example Data Analyst", status: "Offer",
    });
    assert.equal(offer.status, 200);
    let data = await (await fetch(base + "/api/data")).json();
    assert.equal(data.data["tracker.csv"][0]["Current Status"], "Offer");
    assert.ok(data.data["tracker.csv"][0]["Offer Date"]);
    const offerDate = data.data["tracker.csv"][0]["Offer Date"];
    const rejected = await postJson(base, "/api/outcome", {
      applicationId: "APP-001", company: "Example Corp", title: "Example Data Analyst", status: "Rejected",
    });
    assert.equal(rejected.status, 200);
    // Re-read from the server, as a refresh would.
    data = await (await fetch(base + "/api/data")).json();
    const row = data.data["tracker.csv"][0];
    assert.equal(row["Current Status"], "Rejected");
    assert.equal(row["Offer Date"], offerDate, "Offer Date is history and must be preserved");
    assert.ok(row["Reject Date"], "Reject Date is recorded");
    const { countTracker } = await import("../shared-model.js");
    const counts = countTracker(data.data["tracker.csv"]);
    assert.equal(counts.offer, 0, "a corrected Offer must not still count as Offer");
    assert.equal(counts.rejected, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
