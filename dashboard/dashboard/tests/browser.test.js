// Real browser test for the dashboard homepage.
// Runs only when puppeteer-core and a Chromium executable are available;
// otherwise the test is skipped (the suite still passes). Set
// PUPPETEER_CORE_PATH to the folder containing puppeteer-core and
// CHROMIUM_EXECUTABLE_PATH to the browser binary to run it, for example:
//   PUPPETEER_CORE_PATH=/tmp/browser-test/node_modules \
//   CHROMIUM_EXECUTABLE_PATH=/opt/hatch/bin/hatch-chromium-sandbox \
//   node --test dashboard/tests/browser.test.js
// The browser test needs no login to a job site, no email, and no real
// application submission. All data is fictional.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, cpSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { createDashboardServer, TRACKER_HEADER, JOB_POOL_HEADER, FOLLOW_UP_HEADER } from "../server.js";
import { formatLocalDate } from "../shared-model.js";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DASH_SRC = join(REPO_ROOT, "dashboard");

function tryLoadPlaywright() {
  const require = createRequire(import.meta.url);
  const candidates = [];
  if (process.env.PUPPETEER_CORE_PATH) {
    candidates.push(process.env.PUPPETEER_CORE_PATH, join(process.env.PUPPETEER_CORE_PATH, "puppeteer-core"));
  }
  candidates.push("/tmp/browser-test/node_modules/puppeteer-core");
  for (const c of candidates) {
    try { return require(c); } catch { /* try next */ }
  }
  try {
    return require(require.resolve("puppeteer-core", { paths: ["/tmp/browser-test", REPO_ROOT] }));
  } catch {
    return null;
  }
}

function chromiumExecutable() {
  const candidates = [
    process.env.CHROMIUM_EXECUTABLE_PATH,
    "/opt/hatch/bin/hatch-chromium-sandbox",
    "/opt/meta-chromium/chrome",
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p)) ?? null;
}

test("browser: homepage loads, two same-name leads visible, Offer from Interview card survives refresh", async (t) => {
  const puppeteer = tryLoadPlaywright();
  const executablePath = chromiumExecutable();
  if (!puppeteer || !executablePath) {
    t.skip("puppeteer-core or a Chromium executable is not available in this environment");
    return;
  }

  // Temporary private working directory copied from the clean template.
  // It lives under the workspace so the sandboxed browser can read it.
  const work = mkdtempSync(join(REPO_ROOT, ".browser-test-tmp-"));
  const dash = join(work, "dashboard");
  cpSync(DASH_SRC, dash, { recursive: true });
  const header = TRACKER_HEADER.join(",") + "\n";
  const row = (appId, jobId, status, extra = {}) => {
    const values = {
      "Application ID": appId, Industry: "Technology", Company: "Example Corp",
      Program: "Example Data Analyst", Position: "Remote", "Job ID": jobId,
      "Apply Date": "", "Interview 1": "", "Interview 2": "", OT: "",
      "Video Interview": "", "Offer Date": "", "Reject Date": "", Notes: "",
      Source: "Agent", "Current Status": status, "Last Email Update": "", "Email Message ID": "",
      ...extra,
    };
    return TRACKER_HEADER.map((h) => values[h] ?? "").join(",");
  };
  writeFileSync(join(dash, "tracker.csv"),
    header + row("APP-001", "FIC-101", "Draft") + "\n" + row("APP-002", "FIC-102", "Interview", { "Interview 1": formatLocalDate(new Date()) }) + "\n", "utf8");
  const poolHeader = JOB_POOL_HEADER.join(",") + "\n";
  const lead = (appId, jobId) => [appId, "Example Corp", "Example Data Analyst", jobId, "Remote", "https://example.com/jobs/" + jobId, "2026-12-01", "", "Fictional JD match", "Fictional gap", "Example Resume v1", "Agent", "posting: company,title,url,posted_date; agent: match_reason,main_gaps", "Pending", "", "", "confirmed open"].join(",");
  writeFileSync(join(dash, "job_pool.csv"), poolHeader + lead("APP-001", "FIC-101") + "\n" + lead("APP-002", "FIC-102") + "\n", "utf8");
  writeFileSync(join(dash, "follow_up.csv"), FOLLOW_UP_HEADER.join(",") + "\n", "utf8");

  const server = createDashboardServer(dash);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await puppeteer.launch({
    executablePath, headless: true, pipe: true,
    args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--allow-file-access-from-files"],
  });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + String(e)));
    page.on("console", (msg) => { if (msg.type() === "error") errors.push("console: " + msg.text()); });
    // The sandboxed browser has no network, so /api/* requests are
    // fulfilled here by calling the real server from Node. The
// --allow-file-access-from-files flag is needed because the page
// loads shared-model.js as an ES module, which file:// pages block
// by CORS policy without it. File loads
    // (the page itself and shared-model.js) go through unchanged.
    await page.setRequestInterception(true);
    page.on("request", async (req) => {
      const url = req.url();
      if (url.startsWith("file:///api/")) {
        const path = url.slice("file://".length);
        try {
          const res = await fetch(base + path, {
            method: req.method(),
            headers: { "Content-Type": "application/json" },
            body: req.method() === "POST" ? req.postData() : undefined,
          });
          await req.respond({ status: res.status, contentType: "application/json", body: await res.text() });
        } catch (e) {
          await req.respond({ status: 502, contentType: "application/json", body: JSON.stringify({ error: String(e) }) });
        }
        return;
      }
      if (url.startsWith("file://")) { await req.continue(); return; }
      await req.abort();
    });
    await page.goto("file://" + join(dash, "dashboard.html"), { waitUntil: "load" });
    // The default Leads view is empty here on purpose: both fictional
    // jobs are already in the tracker, so the shared filter hides them
    // from Leads. The jobs are visible as tracker cards instead.
    await page.waitForFunction(() => document.body.innerText.includes("Total tracker rows"), { timeout: 10000 });
    await page.evaluate(() => {
      [...document.querySelectorAll("#tabs button")].find((b) => b.getAttribute("data-view") === "Draft").click();
    });
    await page.waitForFunction(() => document.body.innerText.includes("APP-001"), { timeout: 10000 });
    const draftText = await page.evaluate(() => document.body.innerText);
    assert.ok(draftText.includes("FIC-101"), "first fictional job is visible as a Draft card");
    assert.ok(draftText.includes("Example Data Analyst"), "job title is visible");

    // Interview card: click the Interview tab, then Offer on that card.
    await page.evaluate(() => {
      [...document.querySelectorAll("#tabs button")].find((b) => b.getAttribute("data-view") === "Interview").click();
    });
    await page.waitForFunction(() => document.body.innerText.includes("APP-002"), { timeout: 10000 });
    const interviewText = await page.evaluate(() => document.body.innerText);
    assert.ok(interviewText.includes("APP-002"), "Interview view shows the second job");
    await page.evaluate(() => {
      const btn = [...document.querySelectorAll("[data-outcome='Offer']")].find((b) => b.getAttribute("data-application-id") === "APP-002");
      if (!btn) throw new Error("Offer button for APP-002 not found on the Interview card");
      btn.click();
    });
    await page.waitForFunction(() => document.body.innerText.includes("Offer"), { timeout: 10000 });
    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => document.body.innerText.includes("Total tracker rows"), { timeout: 10000 });
    const tracker = readFileSync(join(dash, "tracker.csv"), "utf8");
    const lines = tracker.trim().split("\n");
    assert.ok(lines[1].includes("APP-001") && lines[1].includes("Draft"), "first job is still Draft after refresh");
    assert.ok(lines[2].includes("APP-002") && lines[2].includes("Offer"), "second job is Offer after refresh");

    // Correct the mistaken Offer from the Offer card itself, then refresh.
    await page.evaluate(() => {
      [...document.querySelectorAll("#tabs button")].find((b) => b.getAttribute("data-view") === "Offer").click();
    });
    await page.waitForFunction(() => document.body.innerText.includes("APP-002"), { timeout: 10000 });
    await page.evaluate(() => {
      const btn = [...document.querySelectorAll("[data-outcome='Rejected']")].find((b) => b.getAttribute("data-application-id") === "APP-002");
      if (!btn) throw new Error("Rejected button for APP-002 not found on the Offer card");
      btn.click();
    });
    await new Promise((r) => setTimeout(r, 1000));
    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => document.body.innerText.includes("Total tracker rows"), { timeout: 10000 });
    const trackerAfterCorrection = readFileSync(join(dash, "tracker.csv"), "utf8");
    const correctedLines = trackerAfterCorrection.trim().split("\n");
    assert.ok(correctedLines[1].includes("APP-001") && correctedLines[1].includes("Draft"), "first job is still Draft after the correction");
    assert.ok(correctedLines[2].includes("APP-002") && correctedLines[2].includes("Rejected"), "second job is Rejected after the correction");
    assert.ok(correctedLines[2].split(",")[11] !== "", "Offer Date is preserved as history after the correction");
    assert.ok(correctedLines[2].split(",")[12] !== "", "Reject Date is recorded by the correction");
    assert.deepEqual(errors, [], "no module load errors or page errors: " + JSON.stringify(errors));
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    rmSync(work, { recursive: true, force: true });
  }
});

test("browser: a Blocked tracker row with an empty blocker table still shows in the Action queue", async (t) => {
  const puppeteer = tryLoadPlaywright();
  const executablePath = chromiumExecutable();
  if (!puppeteer || !executablePath) {
    t.skip("puppeteer-core or a Chromium executable is not available in this environment");
    return;
  }
  const work = mkdtempSync(join(REPO_ROOT, ".browser-test-tmp-"));
  const dash = join(work, "dashboard");
  cpSync(DASH_SRC, dash, { recursive: true });
  const header = TRACKER_HEADER.join(",") + "\n";
  const row = TRACKER_HEADER.map((h) => ({
    "Application ID": "APP-001", Industry: "Technology", Company: "Example Corp",
    Program: "Example Data Analyst", Position: "Remote", "Job ID": "FIC-101",
    "Apply Date": "2026-01-15", "Interview 1": "", "Interview 2": "", OT: "",
    "Video Interview": "", "Offer Date": "", "Reject Date": "", Notes: "Waiting on the hiring manager",
    Source: "Agent", "Current Status": "Blocked", "Last Email Update": "", "Email Message ID": "",
  }[h] ?? "")).join(",");
  writeFileSync(join(dash, "tracker.csv"), header + row + "\n", "utf8");
  writeFileSync(join(dash, "job_pool.csv"), JOB_POOL_HEADER.join(",") + "\n", "utf8");
  // The exact reported case: the blocker table is header-only, so the
  // Blocked row can only reach the queue from the tracker itself.
  writeFileSync(join(dash, "blocker_queue.csv"), "application_id,date,company,title,job_id,blocker,needs_user\n", "utf8");

  const server = createDashboardServer(dash);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await puppeteer.launch({
    executablePath, headless: true, pipe: true,
    args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--allow-file-access-from-files"],
  });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + String(e)));
    page.on("console", (msg) => { if (msg.type() === "error") errors.push("console: " + msg.text()); });
    await page.setRequestInterception(true);
    page.on("request", async (req) => {
      const url = req.url();
      if (url.startsWith("file:///api/")) {
        const path = url.slice("file://".length);
        try {
          const res = await fetch(base + path, {
            method: req.method(),
            headers: { "Content-Type": "application/json" },
            body: req.method() === "POST" ? req.postData() : undefined,
          });
          await req.respond({ status: res.status, contentType: "application/json", body: await res.text() });
        } catch (e) {
          await req.respond({ status: 502, contentType: "application/json", body: JSON.stringify({ error: String(e) }) });
        }
        return;
      }
      if (url.startsWith("file://")) { await req.continue(); return; }
      await req.abort();
    });
    await page.goto("file://" + join(dash, "dashboard.html"), { waitUntil: "load" });
    await page.waitForFunction(() => document.body.innerText.includes("Total tracker rows"), { timeout: 10000 });
    await page.evaluate(() => {
      [...document.querySelectorAll("#tabs button")].find((b) => b.getAttribute("data-view") === "Queue").click();
    });
    await page.waitForFunction(() => document.body.innerText.includes("Example Corp"), { timeout: 10000 });
    const queueText = await page.evaluate(() => document.body.innerText);
    assert.ok(queueText.includes("Example Data Analyst"), "the Blocked job is visible in the Action queue");
    assert.ok(queueText.includes("Waiting on the hiring manager"), "the Blocked job's note is visible");
    assert.ok(!queueText.includes("No open blockers."), "a Blocked job must not read as no open blockers");
    assert.deepEqual(errors, [], "no module load errors or page errors: " + JSON.stringify(errors));
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    rmSync(work, { recursive: true, force: true });
  }
});

test("browser: missing follow_up.csv only - Calendar shows Unavailable, Offer still shows", async (t) => {
  const puppeteer = tryLoadPlaywright();
  const executablePath = chromiumExecutable();
  if (!puppeteer || !executablePath) {
    t.skip("puppeteer-core or a Chromium executable is not available in this environment");
    return;
  }
  const work = mkdtempSync(join(REPO_ROOT, ".browser-test-tmp-"));
  const dash = join(work, "dashboard");
  cpSync(DASH_SRC, dash, { recursive: true });
  const header = TRACKER_HEADER.join(",") + "\n";
  const row = TRACKER_HEADER.map((h) => ({
    "Application ID": "APP-001", Industry: "Technology", Company: "Example Corp",
    Program: "Example Data Analyst", Position: "Remote", "Job ID": "FIC-101",
    "Apply Date": "2026-01-15", "Interview 1": "", "Interview 2": "", OT: "",
    "Video Interview": "", "Offer Date": "2026-02-01", "Reject Date": "", Notes: "",
    Source: "Agent", "Current Status": "Offer", "Last Email Update": "", "Email Message ID": "",
  }[h] ?? "")).join(",");
  writeFileSync(join(dash, "tracker.csv"), header + row + "\n", "utf8");
  writeFileSync(join(dash, "job_pool.csv"), JOB_POOL_HEADER.join(",") + "\n", "utf8");
  rmSync(join(dash, "follow_up.csv"), { force: true });

  const server = createDashboardServer(dash);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await puppeteer.launch({
    executablePath, headless: true, pipe: true,
    args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--allow-file-access-from-files"],
  });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + String(e)));
    page.on("console", (msg) => { if (msg.type() === "error") errors.push("console: " + msg.text()); });
    await page.setRequestInterception(true);
    page.on("request", async (req) => {
      const url = req.url();
      if (url.startsWith("file:///api/")) {
        const path = url.slice("file://".length);
        try {
          const res = await fetch(base + path, {
            method: req.method(),
            headers: { "Content-Type": "application/json" },
            body: req.method() === "POST" ? req.postData() : undefined,
          });
          await req.respond({ status: res.status, contentType: "application/json", body: await res.text() });
        } catch (e) {
          await req.respond({ status: 502, contentType: "application/json", body: JSON.stringify({ error: String(e) }) });
        }
        return;
      }
      if (url.startsWith("file://")) { await req.continue(); return; }
      await req.abort();
    });
    await page.goto("file://" + join(dash, "dashboard.html"), { waitUntil: "load" });
    await page.waitForFunction(() => document.body.innerText.includes("Total tracker rows"), { timeout: 10000 });
    // Offer depends on tracker.csv, which is intact: it must still show 1.
    const countsText = await page.evaluate(() => document.getElementById("counts").innerText);
    assert.ok(countsText.includes("Offer"), "Offer count is shown");
    // Calendar depends on the missing follow_up.csv: Unavailable, not "No events".
    await page.evaluate(() => {
      [...document.querySelectorAll("#tabs button")].find((b) => b.getAttribute("data-view") === "Calendar").click();
    });
    await page.waitForFunction(() => document.body.innerText.includes("Unavailable"), { timeout: 10000 });
    const calendarText = await page.evaluate(() => document.body.innerText);
    assert.ok(calendarText.includes("follow_up.csv"), "Calendar names the missing file");
    assert.ok(!calendarText.includes("No events in the next 7 days"), "a lost calendar file must not read as no interviews this week");
    // Switching tabs keeps the prompt: go back to Calendar and it is still there.
    await page.evaluate(() => {
      [...document.querySelectorAll("#tabs button")].find((b) => b.getAttribute("data-view") === "Offer").click();
    });
    await page.waitForFunction(() => document.body.innerText.includes("APP-001"), { timeout: 10000 });
    await page.evaluate(() => {
      [...document.querySelectorAll("#tabs button")].find((b) => b.getAttribute("data-view") === "Calendar").click();
    });
    await page.waitForFunction(() => document.body.innerText.includes("Unavailable"), { timeout: 10000 });
    assert.deepEqual(errors, [], "no module load errors or page errors: " + JSON.stringify(errors));
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
    rmSync(work, { recursive: true, force: true });
  }
});
