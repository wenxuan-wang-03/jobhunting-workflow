# Setup and Playbook

Step-by-step onboarding plus browser and ATS handling. This is the detail behind sections 1, 3, and 4 of `SKILL.md`.

## Setup workflow

Step-by-step onboarding the agent should follow before the first run. This section matches section 0 of `SKILL.md`, in the same order.

## 0. Mandatory first-run onboarding - stop before searching

If `candidate_profile.json` does not exist in the private working directory, STOP. Do not search for jobs, do not verify postings, do not build resumes, do not apply. Ask the onboarding questions in section 1 below in one batch, wait for the answers, fill the profile from those answers only, save it first as `candidate_profile.draft.json`, show the filled profile back to the candidate as a summary, and ask the candidate to confirm or correct it. Only after the candidate explicitly confirms, promote the draft to `candidate_profile.json` (rename the draft file to that name) and remove the draft file. Only then may any searching start. Unknown stays unknown - never guess.

On reopening a session, tell the states apart from the files alone: `candidate_profile.json` exists means confirmed, proceed; only `candidate_profile.draft.json` exists means unconfirmed, show the summary again and ask for confirmation, do NOT start searching; neither file exists means onboarding has not started.

## 1. Ask the minimum config questions first

Ask these before sourcing any leads, in one batch. Do not guess an answer. If the candidate does not know an answer yet, record it as unknown and move on. The questions, in order, are:

- Name and contact details; target job types and roles; preferred locations and remote / hybrid / on-site preference.
- Education (degrees, schools, graduation dates); work experience and skills.
- Work authorization and visa status by country/region (currently authorized, needs sponsorship now or in the future, or unknown).
- Salary expectations, and whether salary is a filter.
- Freshness window and sorting preference; hard skips (titles, experience levels); language and credential requirements (hard stop vs advisory).
- Availability and start date; where the base resume file is; whether the candidate wants a tracker and which type.
- Total and daily application targets; which consents are routine and which need approval each time.

- Tracker: do you already have an application tracker, and if so where is it? If not, do you want the agent to create one from `dashboard/tracker.csv`? When the candidate declines, skip tracker logging and report results in chat instead.
- Resume: build a tailored resume for every role, or submit one base resume? Build tailored resumes only when the candidate says yes.
- Report frequency: after every run, once a day, only when a run finishes, or only when something is blocked?
- Sourcing: how do you want new roles found? Propose options and let the candidate choose, such as a curated job feed they already use, saved searches on job boards, a daily email digest, or direct searches of employer career boards.
- Experience ceiling: what is the maximum required experience you will apply to, and which titles do you skip outright? Record both as configurable fields, not as universal rules.
- Freshness: how fresh must a posting be, such as within 30, 60, or 90 days of publication? Record it as freshness_window_days.
- Sorting: do you want verified-open leads ranked latest first or closest JD match first? Record it as sorting_preference (`latest_first` or `match_first`). Should a close deadline raise a lead in the ranking? Record it as consider_deadline (true or false).
- Language and credentials: which language requirements and credential requirements are hard stops, and which are only concerns to flag for your decision?
- Work authorization, per region: for each country or region where you might apply, are you currently authorized to work there, and do you need employer sponsorship now or in the future? Record one entry per region in work_authorization_by_region, with currently_authorized and needs_sponsorship_now_or_future as true, false, or "unknown". Leave unconfirmed entries as "unknown" - never guess. If a form question and a saved answer disagree in wording, the agent must hand it to the candidate to confirm instead of guessing - never silently pick one wording over the other. How should the standard screening questions about experience, conflicts, and criminal history be answered?
- Certificates: which certificates and credentials stay on the resume and which stay off?
- Resume format: what page size does your market use, how many pages may the resume be, and do you include a cover letter, and in which format?
- Targets: what is your total application target and your daily target?
- Consents: which consents are routine and which need your approval each time?

## 2. Collect the confirmed configuration in one place

Copy `templates/candidate_profile.template.json` to the private working directory as `candidate_profile.draft.json` and fill it from the candidate's answers. It holds name and contact details, base CV path, tracker type, total and daily target, chosen feed, sourcing channels, timezone, hard skips, the never-claim list, screening answers, and consent defaults.

Copy the other templates the same way: `application_rules.md`, `candidate-materials.md`, and `application-progress.json`. The public `templates/` files stay empty.

After filling the draft profile, show it back to the candidate as a summary and ask for confirmation or corrections before any searching starts. Only after the candidate explicitly confirms, rename `candidate_profile.draft.json` to `candidate_profile.json` and remove the draft file. If the session is closed before confirmation, the next session finds only the draft, treats it as unconfirmed, shows the summary again, and waits for confirmation.

## 3. Set up the private working directory

- Create a separate private working directory. Keep this public repo as the reusable package.
- Copy the templates and the `dashboard/` folder into the private workspace.
- Place the resume (ideally an editable DOCX or Markdown source), transcript, and project notes in the private workspace's `my-materials/` folder.
- Tell the agent where the materials are, for example: "My resume, transcript, and project notes are in my-materials/. Read them before we start."
- Never commit the filled copies. See `README.md` Privacy and `scripts/check-public-package.js`.

## 4. Set the file layout for the run

- One folder per day for tailored materials.
- One verify log per sourcing line.
- One sourcing log per run and one run log per run.
- One dated note per day for counts and blockers.
- One tracker file, `dashboard/tracker.csv`, as the primary application record. See `references/setup-and-playbook.md` for the column reference. The lead pool lives in `dashboard/job_pool.csv`; the tracker is the application record. Do not double-count a role that appears in both.

## 5. Schedule the recurring work

- Morning push, mid-morning feed pull, afternoon feed pull, and a morning mailbox and tracker check, reported into one chat at the frequency the candidate chose.
- Treat every scheduled worker report as unverified until you check it against the tracker and the mailbox.
- Compute every time in the candidate's timezone and verify the UTC offset from a reliable source rather than assuming daylight saving rules.

## 6. Agree on communication rules first

- Short messages in the candidate's language.
- Report only confirmed submissions, never predict a total.
- Announce every email draft at once with its recipient and subject.
- Hand the candidate any browser tab by the opening letters of its URL.
- When a step needs the candidate, name the exact site and the exact action, then keep the other lines moving.

## Tracker schema (dashboard/tracker.csv)

## Tracker columns (tracker.csv)

Header, in order:

`Application ID, Industry, Company, Program, Position, Job ID, Apply Date, Interview 1, Interview 2, OT, Video Interview, Offer Date, Reject Date, Notes, Source, Current Status, Last Email Update, Email Message ID`

| Column | Meaning |
| --- | --- |
| Application ID | Stable identifier for this application, for example APP-001. Every row has one. The dashboard, outcome, and calendar endpoints all use it, so two jobs with the same company and title are never confused. |
| Industry | The employer's industry, for example Technology or Healthcare. |
| Company | The employer name, exactly as on the official posting. |
| Program | The exact job title, exactly as on the official posting. |
| Position | Work mode and location, for example Remote, Hybrid, On-site, or a city. |
| Job ID | The job ID from the official posting, when the posting has one. Keep the company plus Job ID association whenever a Job ID exists. |
| Apply Date | The date the application was submitted, YYYY-MM-DD. |
| Interview 1 | The date of the first interview, YYYY-MM-DD, when scheduled. |
| Interview 2 | The date of the second interview, YYYY-MM-DD, when scheduled. |
| OT | The date of the online test, YYYY-MM-DD, when scheduled. |
| Video Interview | The date of the video interview, YYYY-MM-DD, when scheduled. |
| Offer Date | The date an offer was received, YYYY-MM-DD, when received. |
| Reject Date | The date a rejection was received, YYYY-MM-DD, when received. |
| Notes | Application notes: job ID, location, salary range, ATS type, and anything else about this application. |
| Source | Who submitted it, for example Agent, Indeed, Self, or Part-time. Use this column instead of separate tabs. |
| Current Status | The current status, for example Applied, Submitted, Confirmation, Interview, Rejected, or Offer. |
| Last Email Update | The date of the last email about this application, YYYY-MM-DD. |
| Email Message ID | The message ID of the last related email, when the candidate's email provides one. Keep this in the private working copy only. |

## Two renames

This generic schema renames two columns from the original tracker it was adapted from, and changes nothing else:

- `ps` is renamed to `Notes`. It holds job ID, location, salary range, ATS type, and application notes.
- `Gmail Message ID` is renamed to `Email Message ID`. It holds the message ID of the last related email, from whichever email provider the candidate uses.

`Offer Date` sits between `Video Interview` and `Reject Date`. With Application ID first and Job ID after Position, the tracker has 18 columns. Old CSVs without the Application ID or Job ID columns still work: the server matches by company plus title, updates when exactly one row matches, and returns an ambiguity error with the candidate list when several rows match, instead of updating the first row.

## What counts as what

Classification is decided by an explicitly filled Current Status first. History dates are kept, never deleted, but they do not override the latest explicit status. Only when Current Status is empty are the date columns used to infer a status, in this order: Offer Date, then Reject Date, then an interview date, then Apply Date, otherwise Pending.

- **Applied**: Current Status is Confirmation, Applied, or Submitted. Count a row as Applied only when one of those values is set, and only on a success page, an ATS Received status, or a confirmation email. Never count a tracked lead as submitted. When Current Status is empty and Apply Date is filled, infer Applied.
- **Interview**: Current Status is Interview. When Current Status is empty and Interview 1 or Interview 2 is filled, infer Interview.
- **Rejected**: Current Status is Rejected. A row that was once Offer and is now Rejected stays Rejected even though its Offer Date is still filled - the Offer Date is history, the status is the latest result. When Current Status is empty and Reject Date is filled (and no Offer Date is filled), infer Rejected.
- **Offer**: Current Status is Offer. A row that was once Rejected and is now Offer stays Offer even though its Reject Date is still filled. Passing an interview stage is not an offer. When Current Status is empty and Offer Date is filled, infer Offer.
- **Pending**: Current Status is Pending or Needs user, with no submitted or ended history.
- **Draft**: Current Status is Draft. **Saved** is its own category. **Blocked** is its own category. None of these count as Applied.
- **Needs review**: Current Status is a value the mapping does not know. The original text is kept and the row is marked Needs review, never silently counted as Applied.
- **Counts exclude summary rows**: a row with `record_type` set to `company_summary` in `job_pool.csv` is a company summary, not an application, and is never counted in Applied, Rejected, or Offer totals. Dates and job descriptions match the exact role, not the company.

## Source instead of separate tabs

Use the `Source` column to say who submitted the application, for example Agent, Indeed, Self, or Part-time. Do not split the tracker into separate tabs per source. One tracker file holds every application, and the dashboard filters by Source.

## Example row (clearly marked example only - not a real application)

The row below is an invented example to show the column order. It is not a real company, title, or date.

```
Application ID,Industry,Company,Program,Position,Job ID,Apply Date,Interview 1,Interview 2,OT,Video Interview,Offer Date,Reject Date,Notes,Source,Current Status,Last Email Update,Email Message ID
APP-001,Technology,Example Corp,Example Data Analyst,Remote,FIC-101,2026-01-15,,,,,,,Example req ID,Agent,Applied,2026-01-15,
```

Notes on the example: Application ID is APP-001, Program is the exact title (Example Data Analyst), Position is the work mode (Remote), Job ID is FIC-101, Notes holds application notes, Source is Agent, and Current Status is Applied.

## Other CSV schemas

- `job_pool.csv`: `application_id,company,title,job_id,location,url,posted_date,deadline,match_reason,main_gaps,suggested_resume_version,source,field_origin,status,current_stage,record_type,cohort_match_status`. New lead fields: `deadline` is the closing date from the posting, blank when unknown; `match_reason` says which JD requirement matches which confirmed experience; `main_gaps` names what is still missing; `suggested_resume_version` names the resume version to use; `field_origin` records which fields came from the posting page and which are agent judgment, for example "posting: company,title,url,posted_date; agent: match_reason,main_gaps". Dates left blank when the posting does not give them.
- `application_log.csv`: `application_id,date,company,title,job_id,status,notes`
- `blocker_queue.csv`: `application_id,date,company,title,job_id,blocker,needs_user`
- `follow_up.csv`: `application_id,date,company,title,job_id,event,notes`. Every event carries the Application ID of the application it belongs to.

## Application playbook

Browser and ATS handling. This is the detail behind section 4 of `SKILL.md`.

## Account pages: registration vs login

- Read the account page before typing anything and classify it as a registration page or a login page.
- Complete the full registration flow on registration pages and use the login flow only on login pages.
- Treat each Workday tenant as a separate account and never carry a login from one tenant to another.
- Stop after one saved-login failure and move to Create Account. Default to Create Account for a tenant with no confirmed account.
- Check the registration page password requirements before creating an account, because requirements differ by tenant.
- When registration fails, check the page password and field requirements first, then retry registration instead of switching to the login form.
- Search the mailbox for an activation or verification email before asking the candidate for a password, because the link in that email can finish registration without a new password. Tell the candidate at once when an activation email makes a password request unnecessary.

## Resume upload

- Upload the resume first and confirm the attachment appears on the form.
- Drive the upload against the hidden file input element on Workday and similar ATS forms, not against the visible Choose file button, because that button opens an operating system file chooser that automation cannot use.
- When a hidden-input upload fails, use the manual fill path for that role instead of retrying the visible button, and keep the other roles in the batch moving.
- Retry a failed upload once with a short ASCII filename such as `Resume.pdf` and then as a PDF.
- Never submit an application without the resume attached. When the upload cannot succeed, stop and tell the candidate instead of submitting.

## Same-tenant serial submission

- Submit applications to the same ATS tenant one at a time. Wait until the first application confirms submission before starting the next one on that tenant.
- Treat two roles on the same employer career site as the same tenant, even when the job IDs differ, because the ATS can share one candidate profile document set across both roles.
- Check the uploaded resume and cover letter on the confirmation page. Stop and tell the candidate when the displayed document belongs to another role instead of starting the next application.

## ATS quirks

- Expect Workday autofill to fail transiently, sign the session out, and lose the upload, and retry it. Expect a Workday step save to fail with generic page errors and no flagged field, and treat that as a site-side block, preserve the filled tab, and retry later from the same state rather than rebuilding.
- Delete the candidate's academic projects when an ATS autofill misclassifies them as work experience, and never retitle them as jobs.
- Delete old documents from a SuccessFactors profile before uploading new ones, because the profile keeps prior applications' documents. Expect a single document slot on some SuccessFactors forms.
- Expect a PeopleSoft phone field to reject a formatted number and accept plain digits with hyphens.
- Expect iCIMS to accept one transcript file.
- Expect some employer pages to block automation and need the live browser.
- For Lever postings, send the candidate the direct apply link instead of filling the form through the browser, unless the candidate's agent has a reliable Lever path.

## Resume tailoring

- Edit the resume text at the XML level with a helper that preserves formatting, and never use a library that rewrites the file and drops formatting such as rules under headings.
- Set the page size the candidate confirmed on every tailored copy. Verify the result fits within the page limit the candidate confirmed, on a PDF in that page size, and check it on the other common size too, because a resume that fits on A4 can spill onto a second page on Letter. Submit the .docx file only. Keep the summary near three rendered lines, because a four-line summary can push the last section onto a second page.
- Check bullet punctuation after every tailored resume. Make every bullet end with exactly one period and keep headings and role and date lines free of periods.
- Check every tailored resume against the candidate's never-claim list with word-boundary matching, so a substring inside another word does not cause a false alarm. Keep the list current and never add a tool, credential, or experience the candidate does not hold.
- Traceability: every achievement, number, tool, and qualification in a generated resume must trace to a user-confirmed source named in `candidate-materials.md` (Work Experience, Academic Projects, or Personal Projects). Interview practice cases are preparation only and must never be written as real employment, real projects, or real experience.

## Cover letters

- When the candidate wants cover letters, read each one line by line before submitting and list every credential, designation, enrolment, and employment status claim it makes.
- Delete any claim that does not appear on the tailored resume or in the confirmed facts.
- Never write that the candidate is working toward, pursuing, enrolled in, or studying for a credential they have not started, even when they have only expressed interest in it.
- Keep the cover letter consistent with the resume on employment status and credentials.
- Attach a cover letter only where the form accepts it. When the form has no cover-letter field, submit with the resume only. Send cover letters in the format the candidate confirmed.

## Screening questions and consents

- Answer screening questions only from confirmed facts and from answers the candidate confirmed in advance.
- Agree to the consents the candidate marked as routine, and stop at any non-routine legal, reference, or medical release until the candidate approves it.
- Sign electronic signatures on the candidate's behalf only when the candidate has authorized it.
- Leave equal employment opportunity questions blank or choose Prefer not to say, answer how the candidate heard about the role with the source the candidate confirmed, and fill the desired salary with the figure stated in the posting.

## CAPTCHA and bot checks

- Solve CAPTCHAs directly where the agent is allowed to, rather than handing the browser to the candidate.
- Never bypass CAPTCHA, Cloudflare, or anti-bot checks. Move a bot-walled task to the next browser environment and stop when every environment has been tried, then tell the candidate the task did not work and what would unblock it.
