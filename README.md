# Job Application Agent

Run your whole job search from one local folder: collect roles, check each one on the employer's own site, tailor your materials, submit, and watch progress on a dashboard. Any coding agent that can read files and follow written steps can run it - hand it `SKILL.md` and let it work through the steps. It covers the full loop: your profile, what to apply to, resume choices, sending applications, unblocking problems, following up, and seeing it all in one place.

This is a guided workflow with clear limits, not a button that applies for you. The agent completes every field it can confirm, then gathers the missing facts in one handoff. A submission only goes out with authorization that covers it, and an authorization already given stays valid within its stated scope.

## What's in this repo

This is the lite version of the project: fewer files than the full version, with the same tracker schema and dashboard. The reference docs are merged into two files, the candidate templates into four, and the dashboard CSVs live in one place only, in `dashboard/`.

```
SKILL.md                        Core agent workflow and safety contract - start here
AGENTS.md                       Instructions for agents working in this repo
README.md                       This file
LICENSE                         MIT license
references/
  setup-and-playbook.md         Step-by-step onboarding and the ATS playbook, plus the tracker schema
  discovery-workflow-safety.md  Lead discovery, decisions, authorization, checkpoints, safety
templates/
  candidate_profile.template.json    Your facts: identity, contact, work authorization, targets
  application_rules.template.md      What to prioritize, consider, skip, or hand off to you
  candidate-materials.template.md    Answer bank, experience bank, and resume routing
  application-progress.template.json Private checkpoint for resuming unfinished forms
dashboard/                      A ready-to-run local dashboard
  tracker.csv                   Primary application record, header-only starter (18 columns, Application ID first)
  server.js                     Local Node.js server (127.0.0.1 only) with validated outcome/calendar updates
  dashboard.html                The dashboard UI itself
  shared-model.js               Browser-safe shared logic: status classification, matching, local dates
  csv-store.js                  Node-only CSV file reads and atomic writes
  dashboard-model.js            Node wrapper re-exporting shared-model.js and csv-store.js
  check-health.js               Launcher health check: service name plus directory fingerprint
  tests/app.test.js             Data checks and regression tests
  tests/browser.test.js         Real browser test (skipped when no browser is available)
  start-dashboard.bat / .sh     One-click launcher (Windows / macOS-Linux)
  *.csv                         Empty starter data files
scripts/                        Public-package check
```

## Current workflow

Use your existing AI assistant conversation for research, comparisons, decisions and authorized form work, with a separate dashboard for progress. No dedicated agent runtime or model SDK is required. The server binds to 127.0.0.1 only and answers a health check at `/api/health` with the service name and a fingerprint of the dashboard directory (SHA-256 of the real path, first 16 hex characters). The launcher compares that fingerprint with its own directory before opening anything: the same directory reuses a running server, a different dashboard on port 8420 is an error, never opened. The launcher waits at most 20 seconds for a healthy server; if port 8420 is already used by a different service, it stops with a clear error instead of waiting forever. A failed data load names the specific file: only the views that depend on that file show Unavailable, views whose files are intact keep their real numbers. See `references/discovery-workflow-safety.md`.

## Send this to your AI

This workflow is designed to work with any AI coding agent that can read files and follow written instructions - Claude Code, Codex CLI, Cursor, or any other agent. It is not tied to one specific tool, and no step requires a Muse-specific connector. Copy the block below, paste it together with the link to this repo, and send it to your AI:

```
Use SKILL.md to initialize my job search workflow. First ask me the onboarding questions in SKILL.md and fill in my candidate profile, then search and apply only based on my confirmed answers.
```

The AI must complete onboarding before searching: it asks the questions, fills in your profile as `candidate_profile.draft.json`, shows the summary back to you for confirmation, and only after you explicitly confirm does it promote the draft to `candidate_profile.json` and start searching and applying based on your confirmed answers. If you close the conversation before confirming, the next session finds only the draft, shows the summary again, and waits for your confirmation - it does not start searching.

把下面这段连同这个仓库的链接一起发给你的 AI：

```
Use SKILL.md to initialize my job search workflow. First ask me the onboarding questions in SKILL.md and fill in my candidate profile, then search and apply only based on my confirmed answers.
```

AI 必须先完成 onboarding：先问问题、把你的档案写成 `candidate_profile.draft.json`、把摘要拿回来给你确认，只有在你明确确认后，才把它改成正式的 `candidate_profile.json`，然后按你确认过的信息去找岗和投递。如果你还没点头就关掉了对话，下次打开时只会找到草稿，Agent 会再把摘要拿给你确认，不会直接开始找岗。

If you propose a change or correct the workflow, the agent will ask you whether to save it into the skill before changing anything. It will restate the change in plain language, name where it would go, and ask: save it permanently, apply it only for this run, or do not add it.

如果你提议改动或纠正工作流，Agent 会先问你是否要把它存进 skill，再动手改。它会用通俗的话复述改动、说明会改哪个文件，再问你：永久保存、只用这一次，还是不加。

## Quick Start

1. **Download or clone this repo** to your machine (or point your coding agent at the GitHub URL).
2. **Give the agent browser access - required for actually filling out applications.** Research and lead-finding can use public web sources, but filling out real forms and uploading a resume needs the agent to control a real browser. Set this up once, before you ask it to apply to anything:
   - **Claude Code**: add the Playwright MCP server so the agent gets browser tools (navigate, click, type, fill forms, upload files, take snapshots):
     ```
     claude mcp add playwright npx '@playwright/mcp@latest'
     ```
     Restart or reopen your Claude Code session afterward so it picks up the new tools.
   - **Codex CLI or another agent**: check whether it has an equivalent browser-automation or computer-use capability (a Playwright-based MCP server, a built-in browser tool, etc.) and enable it the way that agent documents. Without it, the agent can still do everything up through lead-finding and drafting - it just can't open a real application page and submit it for you.
   - You can skip this entirely if you only want the lead-finding and dashboard-tracking half of the workflow and plan to submit applications yourself.
3. **Set up a private folder of your own, apart from this repo, for everything personal.** Treat this repo as the clean template you never fill in. Have the agent copy the templates and dashboard into your private folder, then add your resume (an editable DOCX or Markdown source is best), transcript and project notes under that folder's `my-materials/` directory. `.gitignore` helps with untracked files but cannot protect changes to already tracked CSVs or templates. Then tell the agent where to look:
   ```
   My resume, transcript, and project notes are in my-materials/. Read them before we start.
   ```
4. **Start a session with your AI coding agent** (Claude Code, Codex CLI, or any agent that can read local files) in this folder and say:
   ```
   Use SKILL.md to initialize my job search workflow.
   ```
   The agent will ask a small set of minimum-viable questions and create personal copies such as `candidate_profile.draft.json` (promoted to `candidate_profile.json` only after you explicitly confirm the summary) and `application_rules.md` in the private workspace, using the source materials and your answers. The public `templates/` files stay empty. Missing sensitive facts remain unknown until you confirm them.
5. **Run a safe first trial.** Tell the agent explicitly:
   ```
   Do a lead-finding-only trial: find 3-5 jobs, classify them, update the dashboard, and don't open application flows or submit anything.
   ```
   This step only needs web search, not the browser automation from step 2 - it is the recommended way to see the workflow work before it touches any real application form.
6. **Open the dashboard** in the private working copy to see progress (Node.js 22 or later; no `npm install` required, there are no external dependencies):
   - Windows: double-click `Start-Dashboard.cmd` (or `dashboard/start-dashboard.bat`)
   - macOS/Linux: run `dashboard/start-dashboard.sh` (requires Node.js installed; run `chmod +x dashboard/start-dashboard.sh` once if needed)
   - This opens `http://127.0.0.1:8420/dashboard.html` in your browser. It reads the CSVs in the same folder live - every refresh shows the latest state, no build step or external dashboard server. Browser applications and your AI assistant may send authorized content to their respective services.
7. **Keep applying with the agent's help**, one company at a time - this is where the browser automation from step 2 actually gets used. After each confirmed submission the agent updates `dashboard/tracker.csv` (the primary application record - see `references/setup-and-playbook.md` for the 18-column schema), plus `dashboard/job_pool.csv`, `dashboard/application_log.csv`, `dashboard/blocker_queue.csv`, and `dashboard/follow_up.csv` as it goes, and asks for submission approval only when the current application does not already have it. You can also open `tracker.csv` directly in Excel or any spreadsheet app - it is a plain CSV, and the dashboard is a view on the same file.

## The Dashboard

The dashboard is a static HTML page plus a tiny local Node server (no framework, no build, no external dependencies). It binds to 127.0.0.1 only. It reads `dashboard/tracker.csv` and `dashboard/job_pool.csv` live and presents these views plus a consolidated action queue:

- **Leads** - rows from `job_pool.csv` that are not yet in the tracker. Each lead shows the company, title, official link, location, Job ID, published date, deadline, match reason, main gaps, suggested resume version, open status, and which fields came from the official posting page versus agent judgment. Dates are left blank when the posting does not give them. A lead that enters the tracker is linked by Application ID / Job ID and is not double-counted.
- **Applied** - tracker rows with Current Status Confirmation, Applied, or Submitted.
- **Pending** - roles with `status = Pending` or `Needs user` and no submitted or ended history, grouped by company and split into "confirmed open, not yet applied" vs "not open / unclear" using the `cohort_match_status` column in `job_pool.csv` (see `references/setup-and-playbook.md` for the full field reference).
- **Draft** - tracker rows with Current Status Draft or Saved. Drafts and saved jobs are never counted as Applied.
- **Interview** - tracker rows with Current Status Interview. When Current Status is empty, an Interview 1 or Interview 2 date infers Interview.
- **Rejected** - rows with Current Status Rejected. A row that was once Offer and is now Rejected stays Rejected even though its Offer Date is still filled.
- **Offer received** - rows with Current Status Offer, separately counted and filtered; passing an interview stage is not an offer. A row that was once Rejected and is now Offer stays Offer even though its Reject Date is still filled.
- **Needs review** - rows whose Current Status is not in the known mapping. The original text is kept and the row is marked for review, never silently counted as Applied.

Offer and Rejected can be recorded from Applied, Interview, Offer, and Rejected cards, so a mistaken result can be corrected from the card itself. Every row is identified by its Application ID, so two jobs with the same company and title are never confused; when the server cannot tell them apart it returns an ambiguity error instead of updating the first row.

`tracker.csv` is the application record and `job_pool.csv` is the lead pool. A role that appears in both is counted once, from the tracker, so the totals never double-count.

The **Action queue** combines open `blocker_queue.csv` items with `Needs user` / `Blocked` roles. Applied / Rejected / Offer counts exclude `record_type=company_summary`; dates and JD match the exact role. CSV writes validate snapshots and roll back failed multi-file updates.

Below the views, a **7-day calendar** shows upcoming events (tests, interviews, anything you schedule) from `follow_up.csv`, using local calendar days in your timezone: an event dated today appears today, the seventh day out is included, and the eighth day is not. Click "+ Add event" to add one: pick the date, search for the company and job, and type the event content freely - whatever you type is used verbatim, since every company's process reads differently. Adding an event only records the event; it never changes the application status. To change a stage as well, the agent must supply the new status plus what confirmed it (success page, ATS status, or confirmation email). Calendar data lives in `follow_up.csv`, and every event carries the Application ID of the application it belongs to.

You can open the CSVs directly in Excel or any spreadsheet app too - the dashboard is a view on the same files, with writes limited to the outcome and calendar actions above. `tracker.csv` is the file to open when you want the full application record: one row per application, with industry, company, exact title, work mode, dates, notes, source, status, and email message ID. See `references/setup-and-playbook.md` for every column.

**Important:** open the dashboard through `start-dashboard.bat` / `start-dashboard.sh`, not by double-clicking `dashboard.html` directly - the page fetches the CSVs over `http`, which browsers block when a file is opened directly from disk.


## What the dashboard can and cannot do

Starting only the local dashboard can do this much, and no more:

- View and edit the local CSVs in `dashboard/`: leads, tracker rows, blockers, and follow-up events.
- Record outcomes and calendar events through the dashboard buttons and forms.
- Run the public-package check and the automated tests.

Everything else depends on an external AI assistant, web search, browser access, or email access:

- Finding and verifying jobs needs web search and, for the official-site check, a browser.
- Tailoring a resume and drafting a cover letter needs an AI assistant with your resume and the job description.
- Filling and submitting a real application form needs an AI assistant with browser automation (for example the Playwright MCP server) and your authorization.
- Reading confirmations, rejections, and activation emails needs access to your email.

Two clear paths:

- **Path A - find jobs, prepare materials, submit yourself.** Use the agent for lead-finding, verification, and tailored materials only. Open the official posting yourself and submit the application, then record it in the tracker or let the agent record it from your confirmation.
- **Path B - authorize the agent to assist filling and submitting.** After Path A, authorize the agent for a specific application: it fills the form with your confirmed facts, uploads the tailored resume, and waits for your approval before the final submit. Each application needs authorization covering that application.

## Safety Boundaries (read references/discovery-workflow-safety.md for the full list)

The agent should never:

- Guess identity, work authorization, compensation, or legal facts.
- Bypass CAPTCHA, Cloudflare, or anti-bot checks, or auto-login through unknown accounts or two-factor authentication.
- Fabricate experience, credentials, or portfolio work.
- Count a saved or tracked job as a submitted application.
- Click final submit without authorization covering the current application; an unchanged, already authorized submission does not require another confirmation.

## Privacy

This repo ships empty templates and an empty dashboard - no personal data. Once you fill in `candidate_profile.json`, `job_pool.csv`, and the rest with your own information, **do not publish that filled-in copy publicly** (don't push your personal fork's data to a public repo, don't screenshot it into an issue, etc.). Keep your working copy private; only the workflow and template layer is meant to be shared.

## Validation

From the repository root:

```
node scripts/check-public-package.js
npm test
```

The public-package check rejects filled starter databases and forbidden private artifacts. Inspect the staged diff as well; no automated check can prove that free text or Git history is anonymous. The regression suite covers CSV parsing and atomic writes, role matching, tracker identity resolution, local-date handling, status classification, outcome separation and the action queue.

Maintainer-private words: if you maintain this template and have your own words to check for, create a file named `.maintainer-sensitive-words.txt` in the repo root, one word per line. It is git-ignored and must never be committed. The checker loads it when present and checks every file against those words, including files in `scripts/`. This repo ships no such file.


## Sources

- **Code:** the dashboard server, CSV model, checker, and tests in this repo were written fresh for this template. No server code was copied verbatim from JobHuntBot.
- **Documentation - adapted, now rewritten:** the opening description, the "guided workflow, not a one-click bot" safety paragraph, and the Quick Start step about setting up a private working directory were adapted from the DanielPan12/JobHuntBot README (MIT, https://github.com/DanielPan12/JobHuntBot) and have been rewritten here in original wording, so no verbatim upstream sentences remain in this README. The overall repo layout (SKILL.md, references/, templates/, dashboard/, scripts/) also follows JobHuntBot's structure.
- **Upstream copyright:** JobHuntBot's LICENSE lists these two lines, reproduced here as required by its MIT license:
  - Copyright (c) 2026 Yvonne He (original ApplyPilot)
  - Copyright (c) 2026 DanielPan12 (JobHuntBot adaptation)
  JobHuntBot states it is a renamed/adapted derivative of Yvonne He's open-source ApplyPilot workflow. Nothing in this project was taken from the separate PyPI project also called ApplyPilot (AGPL-3.0), which is a different project that shares the name.
- **What this project changed:** the skill was rewritten as a generic, config-first template with blank placeholders and mandatory first-run onboarding; the tracker gained a stable Application ID and a Job ID column; the dashboard gained a Leads view, a shared browser-safe status classification, local-date handling, a loopback-only server with a directory-fingerprint health check, and a real browser test; and the public-package check was rewritten to contain no personal words at all.
- **TODO for the maintainer:** choose your public account name and put it in `LICENSE` where it currently says `[TODO: replace with your public account name before publishing - see README, Sources]`.

## License

MIT. See `LICENSE`.

---

# 中文说明

## 这是什么

一个 AI 驱动的求职投递工作流，加本地进度追踪看板。适配任何能读文件、听懂指令的编程 Agent（Claude Code、Codex CLI、Cursor 等），不需要特殊集成，把 `SKILL.md` 甩给 Agent、让它按流程走就行。它把零散的求职变成可重复的系统：候选人档案、筛选规则、简历策略、投递执行、卡点处理、跟进，以及一个浏览器看板一眼看到全部进度。

这不是一键自动投递机器人。它是结构化工作流加明确的安全边界：Agent 先把能确认的字段都填好，再一次性收集缺失信息。最终提交需要授权，已经在授权范围内的提交不需要重复确认。

## 这个仓库里有什么

见上面英文部分的目录结构。核心是根目录的 `SKILL.md`，细节在 `references/` 的 2 份文档里，空模板在 `templates/` 里，本地看板在 `dashboard/` 里，发布检查在 `scripts/` 里。

## 日常使用方式

在你已有的 AI 对话里做求职研究、岗位比较、做决定和授权填表，用独立的看板看进度。不需要专门的 Agent 运行环境或模型 SDK。启动器会等服务器就绪，只用同一个数据目录；冲突的服务会被报告并保持运行。某个数据文件读不出来时，只依赖它的视图显示 Unavailable 并报出文件名，其他视图仍显示真实数字。详见 `references/discovery-workflow-safety.md`。

## 快速开始

1. 下载或 clone 这个仓库到本地（或把 GitHub 链接甩给你的 coding agent）。
2. 给 Agent 配浏览器能力，真正填表和上传简历才需要。Claude Code 用 `claude mcp add playwright npx '@playwright/mcp@latest'` 加 Playwright MCP，重启会话；其他 Agent 按各自文档配等价的浏览器自动化能力。只做找岗和看板的话可以跳过这一步。
3. 另外建一个私有的工作目录，把模板和看板复制过去，再把简历（最好是可编辑的 DOCX 或 Markdown 源文件）、成绩单、项目笔记放到那个目录的 `my-materials/` 文件夹里。公开仓库只留可复用的包，填了个人信息的那份不要公开。
4. 在文件夹里打开 AI coding agent，说：`Use SKILL.md to initialize my job search workflow.` Agent 会问最少的一组配置问题，在私有工作目录里先生成 `candidate_profile.draft.json`，把摘要拿给你确认，你明确确认后才改成正式的 `candidate_profile.json`，同时生成 `application_rules.md` 等个人文件，公开的 `templates/` 保持空白。
5. 先做一次安全试运行：`Do a lead-finding-only trial: find 3-5 jobs, classify them, update the dashboard, and don't open application flows or submit anything.` 这一步只需要网页搜索，不需要浏览器自动化。
6. 打开看板（Node.js 22 或以上，不需要 `npm install`，没有外部依赖）：Windows 双击 `Start-Dashboard.cmd`；macOS / Linux 运行 `dashboard/start-dashboard.sh`（先 `chmod +x` 一次）。打开 `http://127.0.0.1:8420/dashboard.html`，每次刷新都是最新状态。
7. 继续和 Agent 一起投递，一次一家公司。每次确认投递后，Agent 会更新 `dashboard/tracker.csv`（主要的投递记录，18 列结构见 `references/setup-and-playbook.md`），以及 `job_pool.csv`、`application_log.csv`、`blocker_queue.csv`、`follow_up.csv`，只在当前申请没有授权时才问你。`tracker.csv` 也可以直接用 Excel 或任何表格软件打开，它就是一份普通 CSV，看板只是同一份数据的视图。

## 关于看板

看板是静态 HTML 页面加一个很小的本地 Node 服务器（无框架、无构建、无外部依赖），只监听 127.0.0.1。它实时读取 `dashboard/tracker.csv` 和 `dashboard/job_pool.csv`，有线索、已投、待处理、草稿、面试、被拒、拿到 Offer、待核对这几个视图，外加一个合并的待办队列和 7 天日历。线索视图显示官方链接、地点、Job ID、发布日期、截止日期、匹配理由、主要缺口、建议简历版本，以及哪些字段来自招聘页面、哪些是 Agent 的判断。已投指 Current Status 是 Confirmation、Applied 或 Submitted；草稿和收藏绝不算已投；面试指 Current Status 是 Interview，状态为空时才用 Interview 1 或 Interview 2 的日期推断；被拒指 Current Status 是 Rejected，之前拿过 Offer 又改成被拒的，Offer Date 还留着做历史，但分类按最新状态算被拒；Offer 指 Current Status 是 Offer，通过面试不算拿到 Offer；未知状态保留原文并标为待核对。Offer 和 Rejected 可以从已投、面试、Offer、被拒四种卡片上记录，记错了能从卡片上直接纠正。每行用 Application ID 标识，同公司同名岗位不会搞混。`tracker.csv` 是投递记录，`job_pool.csv` 是线索池，同一岗位在两边都出现时只按 tracker 计数，不会重复算。已投 / 被拒 / Offer 的计数不含 `record_type=company_summary` 的汇总行；日期和 JD 按 exact 岗位匹配。CSV 可以直接用 Excel 或表格软件打开，看板只是同一份数据的视图。

加日历事件只记录事件，不会改变申请状态；要同时改阶段，需要明确提供新状态和确认依据。日期按用户本地日历日处理，当天的事件当天可见。重要提示：不要直接双击 `dashboard.html` 打开，要通过启动脚本走 `http://127.0.0.1:8420` 打开，否则浏览器会拦截它读取 CSV。启动器最多等 20 秒，8420 端口被别的服务占用时会明确报错，而不是一直等下去。

## 安全边界（完整清单见 references/discovery-workflow-safety.md）

Agent 绝不能：猜测身份、工签、薪资或法律事实；绕过验证码、Cloudflare 或反机器人检查；编造经历、证书或作品；把“已收藏 / 已记录”的岗位算成“已投递”；在没有覆盖当前申请的授权时点最终提交。

## 隐私说明

这个仓库只带空模板和空看板，没有任何个人数据。一旦你在 `candidate_profile.json`、`job_pool.csv` 等文件里填了自己的信息，**不要把填好数据的那份公开**（不要推到公开仓库，不要截图发到 issue 里）。工作副本保持私有，只有工作流和模板层是用来分享的。

## 验证与公开发布

在仓库根目录运行：

```
node scripts/check-public-package.js
npm test
```

公开包检查会拒绝已填数据的 starter 数据库和禁传的私人文件。也要人工检查待提交的 diff，没有任何自动化检查能证明自由文本或 Git 历史里没有个人信息。


## 看板能做什么，不能做什么

只启动本地看板能做的事：查看和编辑 `dashboard/` 里的本地 CSV（线索、投递记录、卡点、跟进），通过看板按钮和表单记录结果和日历事件，运行发布检查和自动化测试。

其他事依赖外部 AI 助手、网页搜索、浏览器或邮箱：找岗和核实需要网页搜索和浏览器；定制简历需要有你简历和 JD 的 AI 助手；真正填表提交需要带浏览器自动化（比如 Playwright MCP）的 AI 助手和你的授权；读确认信、拒信和激活邮件需要访问你的邮箱。

两条清楚的路：

- **A 路：找岗、准备材料、本人提交。** 只让 Agent 做找岗、核实和定制材料，你自己打开官方页面提交，再记到 tracker 里。
- **B 路：授权 Agent 协助填表和提交。** 在 A 路的基础上，针对某个具体申请授权 Agent 填表、上传定制简历，最终提交前仍需你的批准，每个申请都要有覆盖它的授权。

## 来源

- **代码：** 本仓库的看板服务、CSV 模型、检查脚本和测试都是为这个模板新写的，没有直接复制 JobHuntBot 的服务器代码。
- **文档（改编后已重写）：** 开头介绍、“有明确限制的引导式工作流、不是一键投递”那段安全说明，以及 Quick Start 里关于建私有工作目录的那一步，改编自 DanielPan12/JobHuntBot 的 README（MIT），已经在这里用自己的话重写过，本文不再保留上游的原文句子。仓库整体结构（SKILL.md、references/、templates/、dashboard/、scripts/）也参考了 JobHuntBot。
- **上游版权：** JobHuntBot 的 LICENSE 列出以下两行，按其 MIT 许可要求在此复制：
  - Copyright (c) 2026 Yvonne He (original ApplyPilot)
  - Copyright (c) 2026 DanielPan12 (JobHuntBot adaptation)
  JobHuntBot 自述是 Yvonne He 的开源 ApplyPilot 工作流的改名 / 改编衍生版本。本项目没有取用 PyPI 上另一个同名 ApplyPilot 项目（AGPL-3.0）的内容，那是另一个同名项目。
- **本项目的改动：** 把 skill 改写成通用、配置优先的模板，全部留空占位符，并加了强制的首次 onboarding；tracker 增加了稳定的 Application ID 和 Job ID 列；看板增加了线索视图、浏览器和服务端共用的状态分类、本地日期处理、只监听本机的服务加目录指纹健康检查，以及真正的浏览器测试；发布检查改写成完全不含任何个人词。
- **维护者待定事项：** 在 `LICENSE` 里填你的公开账号名。

## 许可证

MIT，见 `LICENSE`。
