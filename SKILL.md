---
name: job-application-push
description: Run a daily job-application push that sources fresh leads, verifies each posting open on the official site, builds tailored resumes, submits complete ATS applications, and logs only confirmed results.
---

# Job Application Push

Start here. This file is the core workflow and safety contract for any AI coding agent (Claude Code, Codex CLI, Cursor, or any agent that can read files and follow written instructions). There is no special integration. Point the agent at this file and tell it to follow the workflow.

## 0. First-run onboarding - mandatory, before anything else

If `candidate_profile.json` does not exist in the private working directory, STOP. Do not search for jobs, do not verify postings, do not build resumes, do not apply, do not open any application form. No searching happens before onboarding is complete.

Ask the onboarding questions first, in one batch, and wait for the candidate's answers. Then fill the profile from those answers only, save it first as `candidate_profile.draft.json` in the private working directory (copy `templates/candidate_profile.template.json` to that name), show the filled profile back to the candidate as a summary, and ask the candidate to confirm or correct it. Only after the candidate explicitly confirms the summary, promote the draft to `candidate_profile.json` (rename the draft file to that name) and remove the draft file. Only then may any searching start. Unknown stays unknown - never guess, never fill a field from a guess, a similar profile, or a web search about the candidate.

On reopening a session, tell the two states apart from the files alone:
- `candidate_profile.json` exists: the profile is confirmed. Proceed.
- Only `candidate_profile.draft.json` exists: the profile is unconfirmed. The candidate answered the questions but did not confirm yet, or the conversation was closed between filling and confirming. Show the summary again, ask for confirmation, and do NOT start searching until the candidate confirms. Then promote the draft as above.
- Neither file exists: onboarding has not started. Go through the questions above.

Ask, at minimum:
- Name and contact details (name, email, phone, location, timezone).
- Target job types and roles (for example full-time, part-time, internship, contract; and the role titles).
- Preferred locations, and remote / hybrid / on-site preference.
- Education (degrees, schools, graduation dates).
- Work experience and skills (roles, employers, dates, confirmed skills).
- Work authorization and visa status by country/region: for each region, currently authorized to work, needs sponsorship now or in the future, or unknown if unconfirmed.
- Salary expectations, and whether salary is a filter or not.
- Freshness window and sorting preference (`latest_first` or `match_first`).
- Hard skips (titles to skip, experience levels to skip).
- Language and credential requirements (hard stop vs advisory).
- Availability and start date.
- Where the base resume file is.
- Whether the candidate wants a tracker and which type (local CSV in `dashboard/` or their own tracker).
- Total and daily application targets.
- Which consents are routine and which need approval each time.

If a form question and a saved answer disagree in wording, hand it to the candidate to confirm instead of guessing.

## 0b. When the user proposes a change or correction

If the user proposes a new rule, a new preference, or a correction to an existing rule, STOP and do not edit any skill file yet. Restate the proposed change in plain language, say exactly where it would go (which file and section, for example SKILL.md, references/setup-and-playbook.md, templates/application_rules.template.md, or candidate_profile.json), and ask the user to confirm: add it to the skill permanently, apply it only for this run, or do not add it.

- If the user confirms permanently, update the relevant file, then run the publish check and tests and report what changed.
- If the user says only for this run, apply it only to the current run or to the private working copy, and do NOT change the public template.
- If the user says no, do not apply it at all.

Distinguish two kinds of change:
- (a) A personal preference or fact about this candidate (for example a new hard skip, a salary range, a location). That belongs in the private working copy (`candidate_profile.json` or `application_rules.md`), not in the public skill.
- (b) A generic workflow improvement that would help other users too (for example a new ATS quirk, a new verification step). That belongs in the public skill files, only after the user confirms.

## 1. Initialize first - do not apply yet

- Complete section 0 first. Then read `templates/candidate_profile.template.json` and the detail in `references/setup-and-playbook.md`. Do not guess any answer.
- Copy the templates into a separate private working directory. Keep this public repo as the reusable package. The filled copies (`candidate_profile.json` - promoted from `candidate_profile.draft.json` only after the candidate confirms it - `application_rules.md`, `candidate-materials.md`, `application-progress.json`) live only in the private directory and are never committed here.
- Confirm the config before the first run: name and contact details, base CV path, tracker type (local CSV in `dashboard/` or the candidate's own tracker), total target and daily target, sourcing channels, timezone, hard skips, never-claim list, screening answers, routine vs non-routine consents, sorting preference (`latest_first` or `match_first`), freshness window in days, whether to consider deadlines, and work authorization per region (currently authorized and whether sponsorship is needed now or in the future, per region; unconfirmed stays unknown).
- Agree on reporting: short messages in the candidate's language, only confirmed submissions, never predicted totals, every email draft announced at once with recipient and subject.

## 2. Source and verify leads

- Start from the candidate's chosen feed, then use the agent's own channels: LinkedIn, Indeed, aggregators, and direct ATS board searches. See `references/discovery-workflow-safety.md`.
- Source only postings inside the freshness window the candidate confirmed.
- Verify every lead as open on the employer's official site before building anything. Confirm exact title, job ID, and location, and confirm an Apply button is present. Search the page for closed, expired, no longer available, and job not found wording. A status banner can sit above the description text, and a plain text fetch can miss it, so use the live browser for boards known to hide banners.
- Treat an aggregator listing as a lead only, never as proof that a role is open.
- Dedupe every lead by exact rendered title plus job ID against all tracker records before building anything. Watch for company and title variants. Dedupe yourself even when a subagent reports a lead as not in the tracker.
- Rank verified-open leads using the sorting preference the candidate confirmed in `candidate_profile.json`: `latest_first` orders newest postings first, `match_first` orders closest JD match first. Use the freshness window in days and the consider-deadline setting the candidate confirmed. When a deadline is close, weigh it in the ranking and say so. Use older and stretch leads only as fillers.
- For every lead you recommend, explain the recommendation: name which JD requirement matches which confirmed experience from the candidate's materials, and name the gaps that remain. Do not recommend a role on a match score alone.

## 3. Build tailored materials

- Keep the base CV untouched. Copy it for every role and never submit the baseline file directly, unless the candidate said to submit one base resume.
- Mirror the job description keywords in the summary and select the project that matches the role domain. See `references/setup-and-playbook.md` for the resume rules: XML-level edits that preserve formatting, page-size check on the candidate's market size (Letter and A4), one-page limit, and bullet punctuation (every bullet ends with exactly one period).
- Check every tailored resume and cover letter against the candidate's never-claim list. Never add a tool, credential, or experience the candidate does not hold, and never write that the candidate is working toward a credential they have not started.
- Read each cover letter line by line before submitting and list every credential, designation, enrolment, and employment status claim. Delete any claim that does not appear on the tailored resume or in the confirmed facts.

## 4. Apply on the ATS

- Read the account page before typing anything and classify it as a registration page or a login page. Complete the full registration flow on registration pages and use the login flow only on login pages. See `references/setup-and-playbook.md`.
- Treat each Workday tenant as a separate account and never carry a login from one tenant to another. Stop after one saved-login failure and move to Create Account. Default to Create Account for a tenant with no confirmed account.
- Search the mailbox for an activation or verification email before asking the candidate for a password. The link in that email can finish registration without a new password.
- Upload the resume first and confirm the attachment appears on the form. Drive the upload against the hidden file input element on Workday and similar ATS forms, not against the visible Choose file button. Retry a failed upload once with a short ASCII filename. Never submit an application without the resume attached.
- Submit applications to the same ATS tenant one at a time. Wait until the first application confirms submission before starting the next one on that tenant.
- Answer screening questions only from confirmed facts and from answers the candidate confirmed in advance. Agree only to consents the candidate marked as routine. Stop at any non-routine legal, reference, or medical release until the candidate approves it.
- Treat an approval as provisional until its deciding input arrives. See `references/discovery-workflow-safety.md`.

## 5. Log, verify, and report

- Count an application only on a success page, an ATS Application Received type status, or a confirmation email. Log each confirmed application to the tracker right after it confirms.
- Identify every tracker row by company plus job ID, never by row number. Re-read the tracker before reporting a row.
- Check the mailbox every morning for new application messages and update the tracker. Match a rejection by exact job title in the body first, then by job ID, then by official-site status as a tiebreaker. Mark it as needing review when it is still ambiguous rather than guessing.
- When a browser or apply task dies, log where it broke and what was and was not submitted, report it to the candidate, and move on to the next task at once. Never let one dead task stall the whole push.
- Verify a scheduled worker's claims against the tracker, the mailbox, and the pending approvals before repeating them. Send a corrected version when a claim is stale or wrong.
- Update `dashboard/tracker.csv`, `dashboard/job_pool.csv`, `dashboard/application_log.csv`, `dashboard/blocker_queue.csv`, and `dashboard/follow_up.csv` as the run goes, and open the dashboard to see progress. `tracker.csv` is the primary application record; the agent updates it after each confirmed submission. See `README.md` for how to start it.

## Safety boundaries - read references/discovery-workflow-safety.md for the full list

- Never guess identity, work authorization, compensation, or legal facts.
- Never fabricate experience, credentials, or portfolio work.
- Never count a tracked job as a submitted application.
- Never click final submit without authorization covering the current application.
- Never bypass CAPTCHA, Cloudflare, or anti-bot checks, or auto-login through unknown accounts or two-factor authentication.
- Never submit without the resume attached.

## What is in this repo

This is the lite version: fewer files than the full version, with the same tracker schema and dashboard. Verified scope: the automated tests in this repo cover CSV parsing, status classification, atomic writes, tracker identity resolution, local-date handling, and the public-package check, and the dashboard was smoke-tested locally (health, data, and tracker endpoints). Browser form-filling and real ATS submission were not verified in this repo; they depend on the agent's browser access and on each employer's site.

```
SKILL.md                        Core agent workflow and safety contract - start here
AGENTS.md                       Instructions for agents working in this repo
README.md                       Setup, quick start, dashboard, privacy
references/
  setup-and-playbook.md         Step-by-step onboarding and the ATS playbook, plus the tracker schema
  discovery-workflow-safety.md  Lead discovery, decisions, authorization, checkpoints, safety
templates/
  candidate_profile.template.json    Candidate facts: identity, contact, authorization, targets
  application_rules.template.md      What to prioritize, consider, skip, or hand off
  candidate-materials.template.md    Answer bank, experience bank, and resume routing
  application-progress.template.json Private checkpoint for resuming unfinished forms
dashboard/                      A ready-to-run local dashboard (header-only starter CSVs)
scripts/                        Public-package validation
```
