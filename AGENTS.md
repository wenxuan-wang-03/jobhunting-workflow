# AGENTS.md

Instructions for any AI agent working in this repository.

## Start here

- Read `SKILL.md` first. It is the core workflow and safety contract.
- Read the file in `references/` that covers the step you are about to do. Do not duplicate reference detail into `SKILL.md`.
- Never edit a filled-in personal file. Templates in `templates/` stay empty. Personal copies live in a separate private working directory.

## Working rules

- Ask the candidate the config questions in `references/setup-and-playbook.md` before the first run. Never guess identity, work authorization, compensation, or legal facts.
- Verify every posting as open on the employer's official site before building materials. Treat aggregators as leads only.
- Dedupe by exact title plus job ID against all tracker records. Dedupe yourself even when a subagent reports a lead as not in the tracker.
- Tailor the resume per role when the candidate asked for it. Never submit the base CV directly unless the candidate said to.
- Never submit an application without the resume attached. Never click final submit without authorization covering that application.
- Count an application only on a success page, an ATS Received status, or a confirmation email. Report only confirmed submissions, never predicted totals.
- Keep the dashboard CSVs in `dashboard/` in the documented schema. Do not change the header row. Every tracker row has an Application ID; use it to identify rows, never the row number. If two rows share one Application ID, treat the request as ambiguous and change nothing. Use atomic writes with snapshot validation (see `dashboard/csv-store.js`).
- The status classification in `dashboard/shared-model.js` is the single shared mapping for the server and the browser. `shared-model.js` is browser-safe and must never import a Node module; Node-only file access lives in `dashboard/csv-store.js`. Do not add a second copy of the mapping in `dashboard.html`.
- The directory fingerprint is SHA-256 of the real path of the dashboard directory, hex, first 16 characters (see `server.js` dataDirFingerprint and `dashboard/check-health.js`). Launchers must compare the fingerprint from `/api/health` with their own directory before opening anything.
- First-run onboarding is mandatory: if `candidate_profile.json` does not exist in the private working directory, stop and ask the onboarding questions in SKILL.md section 0 before searching or applying. Fill the profile first as `candidate_profile.draft.json`; only after the candidate explicitly confirms the summary, promote the draft to `candidate_profile.json` and remove the draft. If only the draft exists, the profile is unconfirmed: show the summary again and wait for confirmation.
- If the user proposes a change or correction, stop, restate it, name where it would go, and ask whether to save it permanently, apply it only for this run, or not add it. Do not edit any skill file until the user confirms. See SKILL.md section 0b.
- Adding a calendar event only records the event. It never changes an application status unless the caller explicitly supplies a new status plus a basis.
- Keep this repo free of personal data. Run `node scripts/check-public-package.js` and `npm test` before proposing a public release. The checker contains no personal words; maintainer-private words live only in the local, git-ignored `.maintainer-sensitive-words.txt`.

## File layout

- `SKILL.md` - core workflow, under about 200 lines.
- `references/` - setup and playbook, plus discovery, workflow, and safety.
- `templates/` - empty templates only.
- `dashboard/` - local dashboard, server, shared browser-safe model, Node-only CSV store, health check, tests, empty starter CSVs.
- `scripts/` - public-package check.
