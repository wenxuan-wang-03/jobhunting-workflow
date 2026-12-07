# Acceptance

How this lite template was verified, with a completely fictional candidate.
No real application was submitted. All sample data is fictional: candidate
Alex Morgan, Example Corp, Test University, job IDs FIC-101 and FIC-102,
Application IDs APP-001 and APP-002.

Run: Node.js v24, `TZ=America/Vancouver`. Local date at run time was
2026-12-06 in America/Vancouver. The walk-through script is not shipped in
the repo; it ran from a temporary directory and used the real dashboard
server and CSVs in a temporary private working directory copied from the
clean public template.

## Flows run

1. **Init from the clean template.** Copied `dashboard/`, `templates/`,
   `SKILL.md`, and `README.md` into a temporary private working directory
   and filled `candidate_profile.json` for Alex Morgan (sorting preference
   `match_first`, freshness window 30 days, consider-deadline true, one
   work-authorization-by-region entry left as "unknown"). The public
   template's `dashboard/tracker.csv` was still header-only afterwards.
2. **Two same-name jobs.** Added two leads to `job_pool.csv`: Example Corp,
   Example Data Analyst, Job IDs FIC-101 and FIC-102, with official links,
   deadlines, match reasons, main gaps, suggested resume versions, and
   field origins. Both were visible through `/api/data`. Applied count was 0.
3. **Draft plus same-day reminder.** Saved the first job as Draft and added
   a reminder dated today to the second job through `/api/event`. Applied
   count stayed 0, the first job stayed Draft, and the reminder was visible
   in the 7-day calendar on the same local day.
4. **Submit, interview, final result.** Marked only the second job Submitted,
   then Interview, then recorded Offer from the Interview outcome. After a
   fresh read from the server, the first job was still Draft and the second
   was Offer with Offer Date equal to the local date, and the follow-up
   record for the second was still present.
5. **Old tracker compatibility.** A tracker in the old 16-column format
   (no Application ID or Job ID columns) with two same-company same-title
   rows was given an outcome by company plus title. The server returned
   HTTP 409 with both candidates listed, and neither row was changed.
6. **Find-jobs-only trial.** A fresh copy with only a lead in `job_pool.csv`
   showed the lead through `/api/data` with its official link, deadline,
   match reason, main gaps, and suggested resume version, Applied at 0,
   and the next decision (which gaps to close, which resume version to use)
   visible from the lead fields.
7. **Automated checks.** `node scripts/check-public-package.js` passed and
   `npm test` passed: 33 tests, 0 failures.

## Fix to test mapping

- Public checker free of personal words, maintainer-words file, scripts/
  no longer skipped: tests "checker detects a maintainer word in ordinary
  source", "... in a script", "... in a test", "checker does not flag the
  fictional marker without a maintainer file", "loadMaintainerWords returns
  empty when the local file is absent".
- License and attribution: verified by reading the JobHuntBot README and
  LICENSE on GitHub (raw LICENSE file). The exact copyright lines are:
  Copyright (c) 2026 Yvonne He (original ApplyPilot) and Copyright (c)
  2026 DanielPan12 (JobHuntBot adaptation). They are reproduced in README,
  Sources, and in the LICENSE upstream-attribution section. The README
  opening description, the guided-workflow safety paragraph, and the
  private-working-directory step were adapted from the JobHuntBot README
  and have been rewritten in original wording, so no verbatim upstream
  sentences remain. No server code was copied verbatim from JobHuntBot.
- Loopback-only server and health check: tests "server binds to
  127.0.0.1 and /api/health identifies this dashboard" and the launcher
  20-second wait with a service-name check.
- Tracker identity: tests "resolveTrackerRow prefers Application ID",
  "resolveTrackerRow returns ambiguous", "resolveTrackerRow on an
  old-format CSV", "outcome by Application ID updates only that row",
  "outcome on an old-format CSV ... returns ambiguous".
- Leads view: acceptance flows 2 and 6 above; the dashboard renders a
  Leads tab from `job_pool.csv`.
- Status mapping: tests "classifyTrackerRow never counts Saved, Draft, or
  Blocked as Applied", "keeps an unknown status and marks it Needs review",
  "countTracker counts each kind once, including Draft and Needs review".
  The browser loads the same `dashboard-model.js` the server uses.
- Calendar events do not change status: tests "adding a calendar event
  does not change the application status" and "event with a stage change
  but no basis is refused, with a basis it applies".
- Local calendar days: tests "formatLocalDate uses the local date, not
  UTC" and "upcomingEvents includes today and day 7, excludes day 8",
  plus acceptance flow 3 (same-day reminder in America/Vancouver).
- Final result from Interview cards: test "outcome from Interview
  records Offer and the row stays Offer on re-read" and acceptance flow 4.
- Missing data: test "server /api/data reports a missing CSV file by
  name"; the frontend clears stale statistics and names the file.
- Generic template improvements: sorting preference, freshness window,
  consider-deadline, and work-authorization-by-region fields are in
  `templates/candidate_profile.template.json` and asked about in
  `references/setup-and-playbook.md` and `SKILL.md`; experience sources
  are separated in `templates/candidate-materials.template.md`; README
  states what the dashboard alone can do and gives Path A (find jobs,
  prepare materials, submit yourself) and Path B (authorize the agent to
  assist filling and submitting); `SKILL.md` no longer claims the lite
  version is functionally identical to the full version.

## Still needs an external AI or a real browser to verify

- Filling and submitting a real application form on a real ATS site
  (Workday, Greenhouse, Lever, and the rest), including resume upload,
  CAPTCHAs, and bot checks.
- Verifying a real posting as open on an employer's official site.
- Reading real confirmation, rejection, and activation emails.
- The Windows launchers (`Start-Dashboard.cmd`, `start-dashboard.bat`)
  were written but not executed on Windows; they were reviewed by reading
  only. The macOS/Linux launcher logic was exercised only through the
  Node server itself, not through the shell script.
- The Windows launchers were not executed on a real Windows machine;
  their fingerprint-comparison logic was verified by reading them and by
  running the same algorithm through node check-health.js on Linux (see
  the launcher two-directory test below).


## Round 2 - review fixes (this round)

Run: Node.js v24, `TZ=America/Vancouver`. All sample data is fictional.
No real application was submitted.

### Browser demo (real browser, real page)

The dashboard homepage previously could not initialize in a browser:
`dashboard.html` imported `dashboard-model.js`, which imports `node:fs`
at the top level. The fix splits the model: `dashboard/shared-model.js`
holds the browser-safe pure functions (status classification, matching,
local dates) with no Node imports, and `dashboard/csv-store.js` holds the
Node-only file reads and atomic writes; `dashboard-model.js` is now a
Node wrapper re-exporting both. `dashboard.html` imports only
`shared-model.js`.

How the browser test runs in this VM: the Chromium available here runs
sandboxed with no network access, so it cannot reach http://127.0.0.1
directly (verified: a plain http fetch from it fails with
ERR_INTERNET_DISCONNECTED). The test therefore loads `dashboard.html`
from a `file://` URL under the workspace (which the sandbox can read),
with the `--allow-file-access-from-files` flag (needed because the page
loads `shared-model.js` as an ES module, which `file://` pages block by
CORS policy without it), and intercepts the page's `/api/*` requests,
fulfilling each one by calling the real dashboard server from Node. The
browser still runs the real page: the real module import of
`shared-model.js`, the real `load()`, tab switching, button clicks, and
outcome POSTs (forwarded to the real server, which writes the real
CSVs). On a user machine the page talks to the server directly over
http://127.0.0.1:8420 with no proxy. The test is
`dashboard/tests/browser.test.js`; it skips itself when no
puppeteer-core or Chromium is available.

Demo run (fictional candidate Alex Morgan, Example Corp, FIC-101/FIC-102):
started from a private directory, the homepage loaded with no module
load errors and no page errors, the Draft card (APP-001) and the
Interview card (APP-002) were both visible, clicking Offer on the
Interview card recorded the result, and after a refresh APP-002 was
Offer while APP-001 was still Draft. Result: passed, as the browser
test in `npm test`.

### Launcher two-directory test (real, on Linux)

Started server A from a temporary copy of the dashboard, then ran the
other copy's launcher:
- `node check-health.js` on A's directory returned exit 0.
- `node check-health.js` on B's directory returned exit 2 with the
  message naming port 8420 and both fingerprints (running
  fa5a8c44c648ad60, expected 78282db1a323e0c6).
- B's `start-dashboard.sh` exited non-zero with the
  "already in use by a different dashboard" message and did not open A;
  A's health endpoint still returned A's fingerprint afterwards.
- Re-running A's launcher while A was running exited 0 and reused the
  service ("Dashboard is already running for this directory").
- After stopping A, `check-health.js` returned exit 1 (no service).
The fingerprint is SHA-256 of the real path of the dashboard directory,
hex, first 16 characters, computed the same way by the server and by
`check-health.js`. Windows launchers use the same `check-health.js`
comparison; they were not executed on a real Windows machine.

### Duplicate Application ID and calendar consistency

- Two rows sharing Application ID APP-001 with different Job IDs
  (FIC-101, FIC-102): an outcome naming APP-001 and FIC-102 returned
  HTTP 409 with both candidates listed, and the CSV was unchanged.
  Tests: "resolveTrackerRow returns ambiguous for a duplicate
  Application ID even with a Job ID" and "outcome with a duplicate
  Application ID returns 409 and leaves data unchanged".
- An event sent with the right Application ID and a wrong company/title
  ("Wrong Corp" / "Wrong Title") was saved with the tracker row's
  canonical values (Example Corp / Example Data Analyst / FIC-101), and
  the response reported that the supplied values differed. Test: "event
  with a wrong supplied title is saved with the tracker row canonical
  values".
- The outcome buttons now also pass the Job ID, so a record with a Job
  ID but temporarily no Application ID still resolves. Test: "outcome
  by Job ID without an Application ID resolves the right row".

### Statistics match the list

- `filterVisibleLeads` is the one shared filter used for both the Leads
  count and the Leads list, so `company_summary` rows are excluded from
  both. Test: "filterVisibleLeads excludes company_summary from both
  the count and the list".
- When a CSV file is missing or unreadable, the affected statistics show
  "Unavailable" with the filename in the error banner instead of a
  misleading zero. The missing-file branch no longer calls
  `renderCounts()` after `clearStale()`. Test: "formatCount shows
  Unavailable when the source file is not available" plus the existing
  server test "server /api/data reports a missing CSV file by name".

### Onboarding acceptance (simulated walk-through)

Fictional user Ravi Patel, different from the earlier Alex Morgan
walk-through: based in Berlin, Germany; part-time Data Analyst /
internship, Hybrid; BSc Computer Science, Fictional Berlin University,
2024; work authorization Germany currently authorized with no
sponsorship needed, United Kingdom not currently authorized with
sponsorship unknown; salary 40000 EUR, not a filter; freshness window
14 days; sorting `latest_first`; hard skips Senior titles and 5+ years;
English required, German B1 advisory; available 2027-01-15; total
target 50, daily target 5.

Walk-through, using the README "Send this to your AI" starter prompt:
the agent asks the onboarding questions in SKILL.md section 0 in one
batch before any searching; `candidate_profile.template.json` has a
blank field for every question asked; the profile is filled from the
user's answers only; the summary is shown back for confirmation; and
before confirmation the tracker and job_pool are still header-only (no
searching happened). After confirmation a lead can be added, and the
public template stays header-only. Result: passed as a simulated
walk-through. This checks the rule and the template; a live run with a
real external AI tool was not done here.

### Change-confirmation acceptance (simulated)

Fictional user Ravi Patel proposes (a) a new hard skip, "skip all roles
requiring German C1", and (b) a correction, "freshness window should be
14 days, not 30". The rule (SKILL.md section 0b, repeated in
`references/discovery-workflow-safety.md`, one line in README) says the
agent must stop, restate each change in plain language, name where it
would go, and ask: save permanently, apply only for this run, or do
not add it. The simulation verified: the hard skip belongs in the
private working copy `application_rules.md` (personal preference, not
the public skill), the freshness correction belongs in the private
`candidate_profile.json`, and the public skill files were unchanged
before confirmation (hashes of SKILL.md and
`templates/application_rules.template.md` matched before and after the
simulation). Result: passed as a simulated walk-through; no public
skill file was edited by the simulation.

### Automated checks this round

- `node scripts/check-public-package.js`: passed.
- `npm test` (with puppeteer-core and the sandboxed Chromium
  available): 46 tests, 0 failures, 0 skipped. Without a browser
  available the browser test skips itself and the remaining 45 pass.
- Server smoke on 127.0.0.1:8420: `/api/health` returned the service
  name plus a 16-character fingerprint, `/dashboard.html` returned 200,
  `/api/data` returned per-file status, `/api/csv/tracker.csv` returned
  the 18-column header.
- Grep of the whole lite tree: no personal names, schools, employers,
  or cities; no long em dash; no `localhost` in the server or README
  (all addresses are 127.0.0.1). All CSVs are header-only.


## Round 3 - draft profile, corrected Offer, per-view missing files

Run: Node.js v24, `TZ=America/Vancouver`. All sample data is fictional.
No real application was submitted. The user re-ran checks on an
extracted copy before this round and reported: publish check passed,
46 tests with 45 pass, 0 fail, 1 skipped (the browser test, no
Puppeteer + Chromium combination in their environment). That skip is
not a failure: the browser test skips itself when no browser is
available. In this VM the browser tests ran (sandboxed Chromium was
available) and passed, so this round is 54 tests, 0 failures, 0 skipped
here; on a machine without a browser the same suite reports the
browser tests as skipped and the remaining tests still pass.

### 1. Draft profile before confirmation

Problem: SKILL.md said write `candidate_profile.json` first, then show
a summary for confirmation, but the template had no confirmation
state. Closing the conversation between those two steps left a new
session unable to tell "just filled" from "confirmed" from the file
itself.

Fix: the profile is written first as `candidate_profile.draft.json`
and only promoted to `candidate_profile.json` after the candidate
explicitly confirms the summary; the draft file is then removed.
SKILL.md section 0, `references/setup-and-playbook.md` sections 0
and 2, README Quick Start and the "Send this to your AI" block (English
then Chinese), the template comment, AGENTS.md, `.gitignore`, and
`scripts/check-public-package.js` (a filled draft file is now a
forbidden filled template) all describe the same order. A new pure
helper `getProfileStatus` in `dashboard/shared-model.js` returns
`missing`, `draft`, or `confirmed` from the files present: a confirmed
profile exists means confirmed, only the draft exists means
unconfirmed, neither means onboarding has not started.

Acceptance test (simulated walk-through with the real helper, not a
live run with an external AI): in a temporary directory, copied the
blank template to `candidate_profile.draft.json` with fictional
answers and no `candidate_profile.json`. `getProfileStatus` returned
`draft`, so searching was not allowed - the next session must show the
summary again and wait for confirmation. After simulating explicit
confirmation by renaming the draft to `candidate_profile.json`,
`getProfileStatus` returned `confirmed`, the draft file was gone, and
searching was allowed. Tests: "getProfileStatus distinguishes missing,
draft, and confirmed" and "a filled draft profile file fails the
public-package check". Result: passed.

### 2. Correcting a mistaken Offer

Problem: changing a status to Rejected wrote a Reject Date while
keeping the original Offer Date, and the old classification checked
the Offer date first, so a row whose Current Status was clearly
Rejected still counted as Offer.

Fix: `classifyStatus` in `dashboard/shared-model.js` now lets an
explicitly filled Current Status decide first (Applied / Submitted /
Confirmation to Applied, Interview to Interview, Rejected to Rejected,
Offer to Offer, Saved / Draft / Blocked / Pending / Needs user to
their own categories, unknown to Needs review). History dates are
preserved, never deleted, but they do not override the latest explicit
status. Only when Current Status is empty are dates used to infer a
status, in this order: Offer Date, Reject Date, an interview date,
Apply Date, otherwise Pending. `/api/outcome` keeps its
history-preserving behaviour (it sets only the date for the new
status and never deletes the other date). The setup playbook "What
counts as what", the README dashboard sections (English and Chinese),
and the standalone-dashboard section in
`references/discovery-workflow-safety.md` were updated to the same
rule. Offer and Rejected buttons now also appear on Offer and
Rejected cards, so a mistaken result can be corrected from the card
itself.

Acceptance test: Interview -> Offer -> Rejected over the real server,
re-reading from the server after each step. After the correction the
row's Current Status was Rejected, its Offer Date was still filled
(history preserved), its Reject Date was filled, Offer count was 0
and Rejected count was 1. The browser test now goes beyond Offer:
after recording Offer from the Interview card and refreshing, it
records Rejected from the Offer card, refreshes again, and the first
job is still Draft while the second is Rejected with both dates
preserved. Tests: "classifyTrackerRow lets an explicit status win
over history dates", "classifyTrackerRow infers from dates only when
Current Status is empty", "outcome Interview -> Offer -> Rejected
keeps Offer Date but counts as Rejected", and the extended browser
test. One pre-existing test expected an empty status with an Apply
Date to classify as Pending; it was updated to the new rule (empty
status with no dates is Pending; empty status with an Apply Date
infers Applied). Result: passed.

### 3. Per-view missing-file handling

Problem: when one file was missing, the dashboard switched between
"all Unavailable" and "looks normal". Only `follow_up.csv` missing
made every statistic, including Offer, show Unavailable even though
`tracker.csv` was intact, and clicking Calendar then rendered an
empty array as "No events in the next 7 days", so a lost calendar
file read as "no interviews this week".

Fix: a new shared helper `getViewAvailability(view, fileStatus)` in
`dashboard/shared-model.js` returns, per view, whether it is
available and which files are missing. Dependencies: Calendar needs
`follow_up.csv`; Offer, Applied, Pending, Draft, Interview, Rejected,
and Needs review need `tracker.csv`; Leads needs `job_pool.csv` plus
`tracker.csv`; Action queue needs `blocker_queue.csv` plus
`tracker.csv`. `dashboard.html` no longer stops the whole load when
any file is bad: it loads the data, shows the missing filenames in the
banner, renders each view through the helper, and a view whose
dependency is missing shows "Unavailable" with the specific filename
instead of a zero count or an empty-list message. Switching tabs
re-evaluates the helper, so the prompt stays. The Leads count now
uses the same pool-plus-tracker availability as the Leads list.
`/api/data` already returned per-file status (ok / missing / error)
with filenames; that was confirmed, not added.

Acceptance tests: `getViewAvailability` unit tests for
follow_up-only-missing (Calendar unavailable naming `follow_up.csv`,
Offer / Applied / Leads / Queue available) and tracker-missing
(Offer / Applied / Leads / Queue unavailable naming `tracker.csv`,
Calendar available); server test "server /api/data with only
follow_up.csv missing keeps tracker ok"; and a new browser test
"missing follow_up.csv only - Calendar shows Unavailable, Offer
still shows", which also switches tabs away and back to confirm the
prompt stays. Result: passed in this VM (both browser tests ran).

### Automated checks this round

- `node scripts/check-public-package.js`: passed.
- `npm test` in this VM: 54 tests, 0 failures, 0 skipped (was 46;
  +8 new: 2 classification, 1 profile-status unit, 1 draft-checker,
  1 per-view availability, 1 missing-follow_up server, 1
  Interview-Offer-Rejected server, 1 browser missing-file case, plus
  the extended browser Offer-to-Rejected flow). In the user's
  environment the browser tests skip themselves when no browser is
  available; the remaining 52 pass there.
- Server smoke on 127.0.0.1:8420: `/api/health` returned the service
  name plus a 16-character fingerprint, `/dashboard.html` returned
  200, `/api/data` returned per-file status with empty arrays,
  `/api/csv/tracker.csv` returned the 18-column header.
- Grep of the whole lite tree: no personal names, schools, employers,
  or cities; no long em dash; all CSVs are header-only.

### Still needs a real Windows machine or a real external AI to verify

- The Windows launchers (`Start-Dashboard.cmd`,
  `start-dashboard.bat`) were written but not executed on Windows.
- The draft-profile flow and the change-confirmation flow were
  verified here as simulated walk-throughs and unit/server tests; a
  live run with a real external AI tool, where a user answers
  questions, closes the conversation before confirming, and reopens
  it, was not done here.
- Filling and submitting a real application form on a real ATS site,
  verifying a real posting as open, and reading real emails still
  need a real browser and AI, as before.

## Round 4 - ChatGPT review of commit 644f74a (jobhun_agent_4.0)

Run: Node.js v24, `TZ=America/Vancouver`. All sample data is fictional.
No real application was submitted. The reviewer cloned the public repo
at commit 644f74a, confirmed 30 files and a passing public-package
check, and ran `npm test` as 52 pass, 0 fail, 2 browser tests skipped.
It found 1 first-launch problem, 2 dashboard problems, and 1 unfinished
publishing detail. All four are fixed below.

### 1. Launcher health check silently exited 0 from a directory with a space

Problem: `dashboard/check-health.js` line 58 compared `import.meta.url`
with a hand-built `` `file://${process.argv[1]}` `` string. A path with
a space encodes as `%20` in the URL (and Windows drive letters and
backslashes differ too), so from a spaced directory the comparison
never matched, the script did nothing, printed nothing, and exited 0 -
which every launcher reads as "this dashboard is already running".
Reproduced here before the fix: normal path with no server returned
exit 1 with "No service is answering on port 8420."; the same script
copied to `/tmp/Job Hunt Test/dashboard/` returned exit 0 with no
output at all.

Fix: `pathToFileURL(resolve(process.argv[1])).href === import.meta.url`
in `dashboard/check-health.js`. No other file built a `file://` URL
by hand (checked: only this line and the browser test's `file://`
page loads, which are not module-URL comparisons).

Acceptance tests: a new test spawns the real CLI entry point (async
`spawn`, not `spawnSync` - spawnSync blocks this process's event loop
and the test server runs in this same process, so it could never
answer the child's health request while the test waits; a real
launcher is a separate process and never hits this) from a directory
named `Job Hunt Test-...`: no server gives exit 1 with the "No
service" message; its own server on an ephemeral port gives exit 0;
a different spaced dashboard on the same port gives exit 2. Result:
passed. End-to-end with separate processes (the reviewer's Windows
acceptance, Linux equivalent): server started from
`/tmp/Job Hunt Test/jobhunt-agent-lite/dashboard` on port 8420 -
CLI from that directory returned 0, CLI from a second spaced copy
(`/tmp/Job Hunt Test2/...`) returned 2 with the different-dashboard
message, `/api/health` returned 200 with the service name and a
16-character fingerprint, `/dashboard.html` returned 200, and after
stopping the server the CLI returned 1 again.

### 2. Adding a calendar event could report success while dropping the event

Problem: with a `follow_up.csv` whose header lacked the `event`
column, `POST /api/event` returned HTTP 200 `ok: true`, but
`rowsToTable()` writes only the columns in the header, so the saved
row held only date, company, and title and the event text
("Interview") was lost. Reproduced here before the fix with a
fictional tracker row and a header of
`application_id,date,company,title,job_id,notes`: status 200, and
the file afterwards contained only the header plus
`APP-001,2026-12-07,Example Corp,Example Data Analyst,FIC-101,`.

Fix: in `server.js` `/api/event`, before writing anything, check that
the effective `follow_up.csv` header contains every column the event
writes (`FOLLOW_UP_HEADER`). If any are missing, return HTTP 400
`{ ok: false, error: "follow_up.csv is missing column(s): event. ...",
missingColumns: ["event"] }` and leave both files unchanged - a stage
change carried by the same request is not applied either. A missing
`follow_up.csv` still creates a new file with the full header, and an
empty header still defaults to the full header. `dashboard.html` now
shows the parsed error and the missing column names in the page
banner instead of raw JSON.

Acceptance test: "event is refused, naming the missing column, when
follow_up.csv lacks the event column" - 400, error names `event`,
`missingColumns` is `["event"]`, both files byte-identical afterwards.
Result: passed. The repro above now returns 400 and the file is
unchanged.

### 3. A Blocked job could disappear from the Action queue

Problem: README says the Action queue combines open
`blocker_queue.csv` items with `Needs user` / `Blocked` roles, but
`dashboard.html` filtered tracker rows to Pending / Needs user only.
A row marked Blocked with no separate `blocker_queue.csv` entry never
appeared, and the page could say "No open blockers."

Fix: the Queue view now uses the shared `actionQueue()` helper from
`dashboard/shared-model.js` (no second copy of the filter in the
page, per AGENTS.md) with tracker rows filtered to Pending, Needs
user, and Blocked. The helper's second parameter was renamed from
`pendingRows` to `queueRows` and its comment now states the three
categories. A Blocked row with an empty blocker table appears from
the tracker alone; blocker rows keep their "(needs you)" suffix.

Acceptance tests: unit test "actionQueue keeps a Blocked tracker row
with an empty blocker table, and excludes Draft and Applied" (the
Pending / Needs user / Blocked filter is tested there too, since
`actionQueue` itself only combines what it is given), plus a new
browser test with exactly the reported case - one Blocked tracker
row, header-only `blocker_queue.csv`, open the Queue tab: the job and
its note are visible and "No open blockers." is absent. Result:
passed, both here and in the browser.

### 4. LICENSE was still a placeholder

Fix: `LICENSE` line 3 is now `Copyright (c) 2026 wenxuan-wang-03`.
The two upstream copyright lines (Yvonne He, DanielPan12) are kept
in `LICENSE` and in README Sources, as the review asked. Both README
TODO lines are deleted: the English "TODO for the maintainer" line
in Sources and the Chinese "维护者待定事项" line. A grep for TODO
over the whole lite tree now finds nothing. Note, not yet verified
here: whether GitHub now detects the license as MIT - the extra
upstream-attribution section after the MIT text in LICENSE is kept
per the review, so re-check the license badge on GitHub after
pushing; if it still shows NOASSERTION, move that section out of
LICENSE and keep it in README Sources only.

### Automated checks this round

- `node scripts/check-public-package.js`: passed.
- `npm test` in this VM with the browser available
  (`PUPPETEER_CORE_PATH=/tmp/browser-test/node_modules`,
  `CHROMIUM_EXECUTABLE_PATH=/opt/hatch/bin/hatch-chromium-sandbox`):
  58 tests, 0 failures, 0 skipped (was 54 total in the reviewer's run;
  +4 new: 1 check-health CLI spaced-directory test, 1 missing-event-
  column server test, 1 actionQueue unit test, 1 browser Queue test).
  Without a browser available the same suite is 55 pass, 0 fail,
  3 browser tests skipped.
- Grep of the whole lite tree: no TODO left; no personal names,
  schools, employers, or cities; no long em dash; all CSVs are
  header-only.

### Still needs a real Windows machine to verify

- The spaced-directory launcher fix was verified on Linux with
  separate processes (above). The reviewer's Windows acceptance -
  unzip the fixed version to a directory with a space such as
  `Job Hunt Test`, double-click the launcher, confirm it starts this
  copy's dashboard, then start from a second directory and confirm
  it reports the port conflict - still needs a real Windows run.
  `pathToFileURL` is the documented Node API for this conversion and
  handles Windows drive letters and backslashes, but no Windows
  machine was available here.
- Filling and submitting a real application form, verifying a real
  posting as open, and reading real emails still need a real browser
  and AI, as before.
