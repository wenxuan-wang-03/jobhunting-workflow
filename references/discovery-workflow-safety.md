# Discovery, Workflow, and Safety

Lead discovery, decisions, authorization, checkpoints, the standalone dashboard, and safety boundaries. This is the detail behind sections 2 and 5 of `SKILL.md`.

## Lead discovery

Official-source coverage, role comparison, and evidence checks. This is the detail behind section 2 of `SKILL.md`.

## Sourcing channels

Use several channels in parallel, and treat each channel as one parallel line:

- The candidate's chosen curated feed, read newest first. When the feed has a daily email digest, read it as a second line and treat each highlighted role like a feed lead.
- LinkedIn Jobs for high-volume lead discovery.
- Indeed for additional leads with visible posting dates.
- Aggregators for leads only.
- Direct ATS board searches with `site:` queries, for example `site:boards.greenhouse.io`, `site:jobs.lever.co`, `site:jobs.ashbyhq.com`, `site:apply.workable.com`, `site:myworkdayjobs.com`, or `site:jobs.smartrecruiters.com`, plus role and location keywords with a past-month filter.
- Employer career boards in the candidate's target sectors.

Go back to the feed for more leads whenever the day's verified-open leads run short. Only then use the agent's own channels.

## Freshness

- Source only postings published within the freshness window the candidate confirmed.
- Treat an older posting as stale and likely closed.
- Check the real publish date on the official posting before ranking a lead. A feed date can differ from the real publish date, and a live open check does not establish freshness.
- Treat a later publish date as a repost signal, not as proof of a new posting.

## Verify open on the official site

- Open the employer official careers page or ATS listing for every lead before doing any application work.
- Confirm the exact job title, job ID, and location are live on the official posting, and drop leads that are closed, expired, or missing from the official site.
- Search the opened official page for closed, expired, no longer available, and job not found wording before trusting the description text, because a status banner can sit above the description.
- A plain text fetch can miss a status banner, so use the live browser for boards known to hide banners, such as SmartRecruiters and EA, and for pages that return no text, such as Oracle HCM, BambooHR, Jibe, Monday.com, ADP Workforce Now, UKG, and PeopleSoft.
- Treat an aggregator listing as a lead only and never as proof that a role is open. The official site governs, and a mirror posting can outlive the official one.

## Rank before applying

- Rank all verified-open leads using the sorting preference the candidate confirmed: `latest_first` orders newest postings first, `match_first` orders closest JD match first. Use the freshness window in days and the consider-deadline setting the candidate confirmed; when a deadline is close, weigh it in the ranking and say so.
- Use older and stretch leads only as fillers after the fresher and closer leads are applied.
- For every lead you recommend, explain the recommendation: name which JD requirement matches which confirmed experience from the candidate's materials, and name the gaps that remain. Do not recommend a role on a match score alone.
- Track which sources produce the most verified-open leads, and shift effort toward the best channels.

## Dedupe

- Dedupe every lead against all tracker records by Application ID, or by exact rendered title plus job ID, before building anything. Every tracker row has an Application ID; use it whenever two jobs share a company and title.
- Watch for company name variants and title variants, and cross-check job IDs when titles differ, because a title variant defeats an exact-title check.
- Treat a lead with the same company and title but no job ID as a possible duplicate, and check the employer portal for an already applied status before starting a new application.
- Dedupe against every tracker tab or CSV before starting work, and identify each record by company plus job ID.
- Dedupe every lead yourself even when a subagent reports it as not in the tracker. Treat a subagent dedupe claim as untrusted until you check the live tracker.
- Re-read the tracker before reporting a row, because sorting by company shifts row numbers after each write.

## Skips and flags

- Skip a posting when it breaks a hard skip the candidate confirmed, such as a required experience level or a title pattern. Do not flag each one. A per-role override from the candidate wins over any standing skip.
- Flag a material skill or experience gap and a work-authorization concern for the candidate to decide, and never auto-apply a role that is pending a decision. Record the gap in the tracker and in the run log, and check the pending list before every batch, even when the batch is short of its target.
- Flag a language or credential requirement the candidate marked as advisory and let the candidate decide.
- Treat salary as no eligibility filter unless the candidate sets one, and apply even when the posted range sits above or below the candidate's range.
- Check location and work-authorization framing against the candidate's confirmed status before spending verification effort.

## Conversation workflow

Decisions, authorization, checkpoints, and the standalone dashboard.

## Pending decisions

- Mark a role pending decision as soon as you flag a material gap for the candidate to decide, and record the gap beside the tracker entry.
- Exclude a pending-decision role from every later auto-apply batch until the candidate approves it, and do not treat a stretch label as approval.
- Check the pending-decision list before you start a batch, and skip a held role even when the batch is short of its target count.
- Submit a held role only after the candidate approves it, and record that approval before you start the application.

## When the user proposes a change or correction

This is the same rule as SKILL.md section 0b, stated here so the conversation workflow stays consistent with it.

- If the user proposes a new rule, a new preference, or a correction to an existing rule, STOP and do not edit any skill file yet. Restate the proposed change in plain language, say exactly where it would go (which file and section), and ask the user to confirm: add it to the skill permanently, apply it only for this run, or do not add it.
- If the user confirms permanently, update the relevant file, then run the publish check and tests and report what changed.
- If the user says only for this run, apply it only to the current run or to the private working copy, and do NOT change the public template.
- If the user says no, do not apply it at all.
- Personal preferences or facts about this candidate (for example a new hard skip, a salary range, a location) belong in the private working copy (`candidate_profile.json` or `application_rules.md`), not in the public skill. Generic workflow improvements that would help other users too (for example a new ATS quirk, a new verification step) belong in the public skill files, only after the user confirms.

## Approvals are provisional until their input arrives

- Ask for the deciding input in the same message as the approval request, and name the input, the site, and the expiry time when you know it.
- Treat a role as not dispatched while its approval, password, code, or verification request is still outstanding, and report it as awaiting the candidate.
- Label each approval request with the company, the exact title, and the job ID.
- Check for a live approval request for the same role before you dispatch another task or request for it, and do not dispatch a second one while the first is still live.
- When an approval expires, mark the role as not dispatched, re-verify the posting is still open, and fetch a fresh link or code only after that check.
- Nudge the candidate once with the exact expiry time and what it blocks, then wait instead of working around the blocked step.
- Warn the candidate promptly when an upload or password request is waiting, because unapproved requests can time out in hours even when the listed expiry is longer.
- Treat a request from a dead task as doing nothing when approved, and tell the candidate to ignore it. A re-dispatch generates new requests.

## Verification codes

- Treat a verification code as bound to the browser window that requested it. Do not try to type a code from the main chat into a scheduled or delegated task window.
- Stop after one failed attempt to inject a code into another window, and hand the code entry to the candidate at once with the exact site, the code, its expiry when known, and the opening letters of the task window URL.
- Never store a code.
- Re-verify the posting is still open on the official site before you ask for a fresh code or re-dispatch a code-blocked application, because the posting can close while the code waits.

## Task death

- When a browser or apply task dies, log where it broke and what was and was not submitted, report it to the candidate, and move on to the next task at once. Never let one dead task stall the whole push.
- Keep applications to different ATS tenants moving in parallel, and keep applications to the same tenant serial.

## Logging and reporting

- Count an application only on a success page, an ATS Application Received type status, or a confirmation email.
- Log each confirmed application to the tracker right after it confirms. The primary application record is `dashboard/tracker.csv`. Update it after each confirmed submission, along with `dashboard/application_log.csv` when the candidate uses the log.
- Identify every tracker row by Application ID, or by company plus job ID when no Application ID exists, and never by row number.
- Write tracker rows with explicit ranges and keep insert and write operations sequential, never in the same parallel batch. Re-read the rows after writing them to verify the columns.
- Keep a running count and a data-row count side by side and audit the gap between them when there is a tracker. Report the count only after re-reading the tracker, and never carry a total forward from a run log or an earlier message. When there is no tracker, count confirmed submissions from the run log and say so in the report.
- Append a short run summary to the run log after every run, with leads sourced, verified open, dead or screened out, confirmed submissions by company and title, and blockers. Note counts and blockers in the dated daily note.
- Check the mailbox every morning for new application messages and update the tracker when there is one. Match a rejection email by the exact job title in the body first, then by job ID, then by the official-site status as a tiebreaker, and mark it as needing review when it is still ambiguous rather than guessing.
- Read the body of a rejection email before acting on it, because a subject line can look like a confirmation. Treat a draft found in Drafts as unsent and check the Sent folder before claiming an email was sent.
- Report progress at the frequency the candidate chose. Report counts against the target after each batch, naming submitted, blocked, and dropped leads separately.

## Handing work to the candidate

- When a step needs the candidate, name the exact site and the exact action, then keep the other lines moving.
- Hand a blocked browser task to the candidate by the opening letters of its URL, so the candidate can match it to the right tab.
- Announce every email draft at once with its recipient and subject, and wait for approval before sending.

## Standalone dashboard

- The dashboard is a view on the tracker CSVs, not a second source of truth. It reads `dashboard/tracker.csv` and `dashboard/job_pool.csv` live over http from the local server, which binds to 127.0.0.1 only.
- Open it through the launcher (`Start-Dashboard.cmd`, `dashboard/start-dashboard.bat`, or `dashboard/start-dashboard.sh`), not by double-clicking `dashboard.html` directly.
- The dashboard shows Leads, Applied, Pending, Draft, Interview, Rejected, Offer, and Needs review views. Leads come from `job_pool.csv` and show the official link, location, Job ID, published date, deadline, match reason, main gaps, suggested resume version, and which fields came from the posting page versus agent judgment. Applied, Interview, Rejected, and Offer are decided by an explicitly filled Current Status first; only when Current Status is empty are the date columns used to infer a status, and a corrected status never loses its history dates. See `references/setup-and-playbook.md` for the counting rules. A missing data file makes only the views that depend on it Unavailable, with the filename named; views whose files are intact keep their real numbers, and switching tabs keeps each view's prompt.
- Adding a calendar event only records the event. It never changes an application status. A stage change needs an explicit new status plus a basis (success page, ATS status, or confirmation email).
- Dates are local calendar days in the candidate's timezone, never UTC instants. An event dated today appears in the 7-day calendar today.

## Safety and boundaries

Privacy, consent, and what should never be automated. This is the full list behind the short version in `SKILL.md`.

## Never guess or fabricate

- Never guess identity, work authorization, compensation, or legal facts.
- Never fabricate experience, credentials, or portfolio work.
- Never add a tool, credential, or experience the candidate does not hold.
- Never write that the candidate is working toward, pursuing, enrolled in, or studying for a credential they have not started, even when they have only expressed interest in it.
- Answer screening questions only from confirmed facts and from answers the candidate confirmed in advance.
- Keep the resume text consistent with the application form.

## Never submit without the basics

- Never submit an application without the resume attached. When the upload cannot succeed, stop and tell the candidate instead of submitting.
- Never click final submit without authorization covering the current application. An unchanged, already authorized submission does not require another confirmation.
- Never count a saved or tracked job as a submitted application. Count only on a success page, an ATS Received status, or a confirmation email.

## Never bypass protections

- Never bypass CAPTCHA, Cloudflare, or anti-bot checks.
- Never auto-login through unknown accounts or two-factor authentication.
- Never store a verification code, and never reuse a code from another browser window.
- Move a bot-walled task to the next browser environment and stop when every environment has been tried.

## Consent

- Agree only to consents the candidate marked as routine, such as routine accuracy declarations and standard form items.
- Stop at any non-routine legal, reference, or medical release until the candidate approves it each time.
- Sign electronic signatures on the candidate's behalf only when the candidate has authorized it.
- Announce every email draft at once with its recipient and subject, and wait for approval before sending.

## Privacy

- This repo ships empty templates and an empty dashboard - no personal data.
- Once the candidate fills in `candidate_profile.json`, `tracker.csv`, and the rest with their own information, do not publish that filled-in copy publicly. Keep the working copy private; only the workflow and template layer is meant to be shared.
- Do not include a real resume, tracker data, credentials, or message IDs in any public file, commit, screenshot, or issue.
- Run `node scripts/check-public-package.js` before any public release, and inspect the staged diff as well. No automated check can prove that free text or Git history is anonymous.
