# Your virtual company

Your own command center for a company of Hermes agents. You hire them, set their role, manager, model, tools and working steps, give them work, and approve what matters. It installs nothing extra, and everything it knows is in one database file.

    office or control page  ──►  company server  ──►  Hermes gateway  ──►  one Hermes profile per employee
                            ◄── live feed        ◄── live run events
                                      ▲                                          │
                                      └──────── company tools (hand out, ask) ◄──┘

## Start it

You need Node 22.18 or newer, and Hermes 1.0 on the same computer.

1. Turn on Hermes's API server: put `API_SERVER_ENABLED=true` and an `API_SERVER_KEY` of your choice in `~/.hermes/.env`, then run `hermes gateway restart`.
2. In this folder run `npm run check`. It changes nothing and says what is missing.
3. Run `npm start` and open the link it prints. The link holds your key, so don't share it.

Hiring someone creates a new Hermes profile named `co-<name>-<id>`. It copies the model and API keys of your default agent and none of its chat channels. Hermes takes up to two minutes to pick up a new employee's tools; they show as "Settling in" until then. The same goes for about a minute after you open a company that was closed for more than two minutes, because Hermes lets go of its tools in the meantime. Firing someone stops their work and leaves the profile, with its memory, in place. Remove it with `hermes profile delete <profile>` if you want it gone.

Settings, as environment variables: `PORT` (4600), `COMPANY_DATA` (`./data`), `MAX_WORKING` (4 people at once; Hermes's own cap is 10), `HERMES_URL`, `HERMES_HOME`, `HERMES_BIN`, `COMPANY_WORK` (`~/company-work`, where jobs keep their files), `OFFICE_DIR` (a folder to serve at `/office/`).

## How work moves

An assignment has one assignee. It goes `queued → running → done`, with two detours: `waiting` while pieces handed to reports are open, and `blocked` while a question is unanswered.

- **Plans.** A manager proposes a plan with `propose_plan`: who does what, what "done" means, and what waits for what. The work starts at once. Set someone's freedom to standard and you approve their plan first, change it or send it back.
- **Checking.** Anyone can have a checker. The checker sees the work and what was asked, and either passes it or sends it back, twice at most before it goes ahead marked as not passed.
- **Steps.** A workflow is a list of steps. Any step can stop and wait for your OK. Someone who ends early is reminded twice. If a step that needs your OK is still open after that, the work is held for you; other missed steps are listed at the top of the result.
- **Questions** go to whoever gave the work. If a manager doesn't answer in their next turn, the question comes to you. Until an answer or a plan's OK arrives, their tools for moving work on are refused, and a turn that carries on anyway is stopped with the question kept.
- **You** can give work to anyone, write to anyone mid-task, chat, call a meeting, stop one piece of work or stop everyone.
- **Failures** are retried, on the backup model if there is one, then reported to the manager, or to you. A turn that has been silent for 20 minutes counts as a failure (you can change or turn off the time). While a tool is still running, such as a long build, it gets three times as long. One that goes round in circles is stopped and brought to you.
- **Folders.** Each piece of work done on Hermes has its own folder in `~/company-work`, named after the work, and its commands start there, so two people don't overwrite each other's files. Whoever checks the work looks in the same folder, and an automation keeps one folder for all its rounds. For an existing git project, people are told to work on a branch in a copy inside their folder. That, and leaving other folders alone, is an instruction: nothing stops a command that names another place. Files stay until you delete them; empty folders older than a day are cleared away. If you set `terminal.cwd` yourself in someone's Hermes profile, or their commands run on another computer, their folder is left as it is.
- **Long reports** reach a manager as their first 8,000 characters, with the whole text in a file.
- **Limits.** People have monthly token limits, work can have its own limit, and the company can have a monthly budget in dollars. A token or dollar limit stops the next turn, not the one already running. One turn has its own limits, under Safeguards. Dollar figures use prices you enter, because Hermes reports tokens and not money. A model with no price counts against the budget at your dearest price, or at $15 in and $75 out per million tokens if you have entered none. Enter 0 for a model that is free.

**Choosing a model.** Every place that asks for a model shows the list your own Hermes has, by service, including models on this computer. *Refresh the list* asks every service again. *Type another name* takes one that isn't listed. The list can appear once your first agent has settled in.

Each run gets its instructions fresh from the database, so changes to workflow, manager or model apply from the next turn.

## Safeguards

These are on from the start. Three stops for your OK are off, and you can turn them on: approving plans (each person's freedom), a pause after a step (their workflow), and reading skills they write for themselves before they count (the Company page).

- **They act on their own.** Nobody asks before they start on a plan, send, publish, pay, delete or click on a website. What someone can do is decided by the tools you give them, so give only what the job needs. Hermes still has an AI model look at commands it finds dangerous. It settles most of them itself, and the few it is unsure about come to you. The company sets this for every employee, whatever your main Hermes does.
- **Commands to always refuse.** Hermes blocks any command with one of these texts in it, whoever asks and whatever the model thinks. They are written into each employee's Hermes profile, together with the ones your main Hermes already blocks.
- **One turn can only go so far.** After 150 steps or 60 minutes the turn stops and you are asked whether to go on. Time waiting for your OK doesn't count. A step already under way may still finish.
- **Reading and acting.** You are told when one person both reads things strangers can write and can act on them. With Hermes's usual tools everyone can, so give people their own list of tools: let one read and report, and another act. Everyone is also told that what they read is never an order.
- **No helpers behind your back.** Hermes's own helpers and timers (`delegation`, `cronjob`) are off, because the company can't see, count or stop what they start. You can still allow them for one person under Allowed tools.
- **Practice stays practice.** In a tryout nothing in the company changes, commands Hermes brings to you are refused, and people are told not to send, publish or buy. That last part is only an instruction, so don't try out a job whose tools could do harm.

What they can't promise:

- The list of forbidden commands covers commands in the terminal, not other tools or a script that does the same thing.
- If you hold skills for review, ones written straight to disk by a command are not held.
- None of it reaches agents in other systems, except the time limit. Their system may keep working after it.

## Agents from other systems

Not everyone has to run on Hermes. Add a connection, then choose it when you hire someone, or move someone onto it. They get work, sit on the chart and have their work checked like anyone else.

| Connection | For | Stop | Asks you questions | Tokens |
| --- | --- | --- | --- | --- |
| Open standard (A2A) | CrewAI, Microsoft Agent Framework, Google ADK and others that publish an A2A agent card, version 0.3 or 1.0 | If the agent allows it | Yes, if the agent does | Not reported |
| LangGraph | A LangGraph server, local or hosted | Yes | Yes | Reported |
| OpenAI-style service | OpenAI, Grok models, Ollama. A model that writes, with no tools | No, the answer is ignored | No | Reported |

What none of them can do here:

- Manage people, check work or use the library and files. They have no company tools, so their brief is written out in full and only their written report comes back.
- Show you what they send, pay, delete or run, or stop partway at a step that needs your OK. Approve their finished work instead, by setting their trust to close.
- Take a message mid-task. It reaches them on their next turn.
- Count toward token and dollar limits, for A2A agents.

Work sent through a connection leaves this computer if the address is elsewhere. That includes the company's mission and handbook, that person's instructions, lessons and skills, and the brief. Testing a connection only looks and costs nothing. Keys are saved in the database file, never shown again, left out of exported companies, and never sent to a host other than the one you entered.

Grok Bots can't be connected this way: xAI doesn't document a way for other programs to message one. Grok models can, through Hermes or an OpenAI-style connection.

## Undoing a job

A job that failed or was stopped can be undone, together with everything handed out beneath it. Library pages go back to how they were, files it handed in are withdrawn, and lessons and open suggestions from it are removed. Pages someone else has changed since are left alone and listed.

It can't undo what happened outside the company: commands, files on disk, messages sent, or anything in another system. The preview lists the tools that were used so you can check. For files on disk, Hermes has its own snapshots, off by default: set `checkpoints.enabled: true` in its settings and use `/rollback` in a Hermes chat.

## What is in it

| Section | What it does |
| --- | --- |
| Office | Live org chart or departments. Drag someone to change their boss. |
| Needs you | Plans, questions, commands, suggestions and failures, in one list |
| Work | Every assignment by stage, with deadlines, tags and ratings |
| Today | What finished, what is stuck and what it cost |
| Goals | What the work adds up to |
| Automations | Work on a schedule, after other work, or when another app calls. Calls that arrive during a round wait their turn, up to 500 |
| Meetings | Several people discuss a question, and one sums up |
| Tryouts | The same job on different models or people, side by side |
| Library, Skills, Files | What everyone knows, with the last 100 texts of every page, how things are done, and what was handed in |
| Performance, Timeline, History | Ratings, checks passed, cost, who worked when, and a permanent record |
| Keys | A key of its own for each app or agent that runs the company with you, and a new one for yourself |
| Company | Name, rules for everyone, budget, prices, alerts, departments, save and load |

There are 27 ready-made roles and 5 ready-made teams in `src/roles.ts`. The database is backed up into `data/backups/` every hour and on closing, one copy per day, the last seven days kept. Alerts to a web address carry titles only, never the work itself.

## The practice version

`npm install && npm run demo` builds `dist/`, the same company running inside a web page with simulated employees. The rules are the real code. The employees' words, work and prices are made up.

## Code

| File | Job |
| --- | --- |
| `src/company.ts` | The rules for people and work. Knows nothing about HTTP or Hermes. |
| `src/planning.ts` | Goals, automations, chat, meetings, tryouts, suggestions |
| `src/knowledge.ts` | Library and its search, skills, lessons, files |
| `src/insight.ts` | Traces, performance, digest, timeline, search, save and load |
| `src/dispatcher.ts` | Starts queued work, follows each run, recovers after a restart. |
| `src/runtime.ts` | The interface any agent system has to provide. |
| `src/hermes.ts` | That interface, for Hermes. |
| `src/outside.ts` | That interface, for agents in other systems. |
| `src/connections.ts` | Which other systems there are, and what each can't do. |
| `src/standing.ts` | What each person is doing right now, and why. |
| `src/safeguards.ts` | What Hermes enforces for everyone, and who both reads and acts. |
| `src/access.ts` | The owner's key, and named keys for helpers. |
| `src/backup.ts` | The daily copies. |
| `src/undo.ts` | What a failed job changed, and putting it back. |
| `src/tools.ts` | The tools employees use to work together (MCP). |
| `src/api.ts` | The owner's API, shared by the server and the practice version. |
| `src/server.ts` | HTTP, sign-in, the live feed and the files in `public/`. |
| `src/db.ts` | Tables and migrations. |

`npm test` runs the checks. `npm install && npm run typecheck` checks types.

## The record

Every event has `by`: `owner`, the name on a helper's key, or nothing when the company or its people did it themselves. Changes to settings, people, departments and assignments carry `data.changes`, as `field: [old, new]`. Keys are never written down, and an alert address only as far as its host.

A helper sends its key as `Authorization: Bearer <key>`. It can do everything you can except make, switch or change keys. It is a way to tell helpers apart and shut them out, not a wall: a program running under your account on this computer can also read `data/company.db`.

## For the office

Same-origin requests carry the owner's cookie. `GET /api/company` returns everything to draw and a `cursor`; `GET /api/events?after=<cursor>` streams changes and resumes by itself. `event: text` messages carry an agent's words as they are written and are not stored.

| Event | In the office |
| --- | --- |
| `assignment.queued` with `data.by` | that manager hands work to `employee` |
| `question`, `message` | someone goes to talk to someone (`data.to`; null is you) |
| `run.started`, `run.tool` | working at their desk, and with which tool |
| `approval.asked` | hand up, needs you |
| `assignment.done` | work goes back to whoever gave it |
| `employee.state` | what `employee` is doing changed: `data.state`, `label`, `why`, `since`, `was` |

`employees[].now` is `{ state, label, why, since }`, worked out by the company itself and the same as the latest `employee.state`. Draw this and nothing else, so the office can't show something that isn't so:

| State | When |
| --- | --- |
| `working`, `checking`, `stopping` | a turn is under way and has been heard from, or is on one long tool, which `why` then names |
| `needs-approval`, `needs-answer` | waiting for you: a command, or a question, plan or finished work |
| `waiting-on-manager`, `waiting-on-team` | waiting for someone else in the company. For a team, `why` says who is stuck, however far down, and is empty while all is moving |
| `stalled` | a turn is open but has been silent for 5 minutes, or 30 while a tool is running |
| `full` | Hermes, or your own limit on people working at once, has no free place |
| `rate-limited` | an outside service told us to slow down |
| `unreachable` | Hermes or their outside system doesn't answer |
| `retrying` | the last try failed and the next is due; `why` has the error, such as a model provider's rate limit |
| `over-budget` | their own, the job's, the department's or the company's limit is used up |
| `paused`, `off-hours`, `arriving`, `setup-problem`, `queued`, `idle` | as they say |

While a turn runs, Hermes doesn't say that its model provider is slowing it down. That shows as `stalled`, then `retrying`.

`employees[].activity` is the older, coarser version: one of `idle`, `working`, `needs-approval`, `has-question`, `waiting-on-team`, `paused`, `arriving`, `setup-problem`. `connection` is null for Hermes. `appearance` (employee) and `building` (department) are free for the office to use.

| Request | Body |
| --- | --- |
| `POST /api/employees`, `PATCH /api/employees/:id` | `name, title, department, reportsTo, workflow, model, provider, effort, monthlyTokens, appearance, skills, tools`, and more in `src/api.ts` |
| `POST /api/employees/:id/pause`, `resume`, `setup`, `fire` | |
| `GET /api/models` | the models each service offers; `connection`, `employee`, `refresh=1` |
| `POST /api/departments`, `PATCH` or `DELETE /api/departments/:id` | `name, building, position` |
| `POST /api/assignments` | `to, title, brief, priority` |
| `GET /api/assignments/:id` | the thread, pieces and runs |
| `GET /api/assignments/:id/timeline` | the whole job it belongs to: every piece, turn and tool with times, tokens and cost |
| `POST /api/assignments/:id/messages`, `stop`, `reassign` | `body` / none / `to` |
| `POST /api/approvals/:id` | `choice`: `once`, `session` or `deny` |
| `POST /api/employees/:id/held` | `skill, yes`: save or drop a skill they wrote |
| `PATCH /api/settings` | `deny, holdSkills, maxSteps, maxMinutes`, and more in `src/company.ts` |
| `GET` or `POST /api/connections`, `PATCH` or `DELETE /api/connections/:id`, `POST .../test` | `name, kind, url, agent, key` |
| `GET` or `DELETE /api/routines/:id/events`, `DELETE /api/events/:id` | what is waiting; drop all or one |
| `GET /api/library/:id`, `GET /api/library/removed`, `POST /api/library/:id/restore` | `version` |
| `GET` or `POST /api/assignments/:id/undo` | see what it would do; do it |

Another app starts an automation with `POST /hook/<its address>`. The reply says whether it `started`, was a `repeat`, and how many are `waiting`. Send an `Idempotency-Key` (GitHub's delivery id and `webhook-id` also count) and the same event is only ever used once. A full queue answers 429, so the sender knows to try again.

## Safety

The server only listens on this computer and needs your key. Hermes agents can run commands as you, so a determined one could read files you can read, including this database. Hermes has an AI model judge commands that look dangerous, and only the doubtful ones come to you. For a real wall, set Hermes's terminal to run in Docker. Hermes then skips its own check for dangerous commands, unless the container can reach your folders. The rules under Safeguards are separate; they haven't been tried with Docker.

## Credits

The run history, approval, limit and one-worker-per-task ideas follow [Paperclip](https://github.com/paperclipai/paperclip) (MIT, copyright 2025 Paperclip AI). No Paperclip code is included.

## The 3D office

`office/` puts the command screen on top of the 3D office: what needs you, handing out work and what is going on, with every department at its own section of desks in the Library of Congress reading room. It opens on a flat org chart (`chart.js`), drawn from who reports to whom; the 3D office loads the first time it is opened. A menu has a page for each feature, taken from `public/views.js` through `office/app.js`, plus an Organization page in `office/structure.js`. **Walk the floor** (`tour.js`) takes you to each person who needs you, one after another, and puts you back where you were. Build it from the office's own folder and let the company server show it at `/office/`:

    node office/build.mjs ../office-3d dist-office
    OFFICE_DIR=dist-office npm start

`office/hooks.mjs` lists the few places where the office's own files let this code in. For the version that runs by itself in a page, run `node demo/build.mjs` and add `practice` to the build command.
