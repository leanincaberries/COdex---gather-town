# What the command screen needs for the new engine features

All under the owner API. Errors come back as `{ "error": "plain sentence" }` and are written to be shown as they are.

## GET /api/company, new fields
- `connections`: list of `{ id, name, kind, url, agent, hasKey, people: [employee ids], label, stop: "yes"|"maybe"|"no", asks, tokens, limits: [sentences], problem }`. `problem` is "" unless it can't be reached now. Hermes is not in this list; its state is still `hermes`.
- `employees[].connection`: connection id, or null for Hermes.
- `routines[].waiting`: how many events are waiting.
- `GET /api/assignments/:id`: `files[].withdrawn` (true after an undo), `runs[].connection`.

## Outside agents page
- `GET /api/connections` -> `{ kinds: [{ kind, label, about, address, agent, stop, asks, tokens, limits }], connections: [...] }`. `kinds[].address` is hint text for the address box. `kinds[].agent` is the label of the agent box; hide that box when it is "".
- `POST /api/connections` `{ name, kind: "a2a"|"langgraph"|"chat", url, agent?, key? }` -> the connection. The key is never sent back, only `hasKey`.
- `PATCH /api/connections/:id`, same fields. Leave `key` out to keep it; "" removes it. A new host needs the key again.
- `POST /api/connections/:id/test` `{}` -> `{ ok, problem, name, about, agents: [names] }`. Costs nothing. When `ok` is false and `agents` is not empty, offer those as choices for `agent`.
- `DELETE /api/connections/:id`. Refused (409) while anyone works through it.

## "Runs on" when hiring or editing
- `connection: id | null` in `POST /api/employees` and `PATCH /api/employees/:id`.
- For a connection, hide tools, provider, effort, backup model, "checks" and "manages" choices; keep model only for kind `chat`. Show that connection's `limits`. The engine refuses the rest with a clear sentence: reports, checker role, or a step with `ask: true`.
- Moving someone clears their model settings and starts their open work over. Refused while they are working.
- `setup: "error"` with `setupError` means the connection didn't answer. `POST /api/employees/:id/setup` tries again.

## Waiting events on an automation
- `GET /api/routines/:id/events` -> `{ waiting: [{ id, source: "hook"|"after", body, at, assignment: null }], handled: [same, with assignment id] }`
- `DELETE /api/events/:id` drops one. `DELETE /api/routines/:id/events` drops all that are waiting.

## Library history
- `GET /api/library/:id` -> `{ id, title, removed, versions: [{ id, number, title, body, author, assignment, undid, at }] }`, newest first. `author` null is the owner. `undid` is set when an undo wrote it.
- `POST /api/library/:id/restore` `{ version: <versions[].id, a number> }` -> the same shape.
- `GET /api/library/removed` -> removed pages `{ id, title, body, author, updatedAt }`. Restore works on them too.

## Undo a job (status failed or cancelled)
- `GET /api/assignments/:id/undo` -> `{ possible, why, pages: [{ id, title, action: "restore"|"remove", version }], files: [{ id, name, version }], lessons: [{ id, employee, body }], suggestions: [{ id, by, kind, why }], kept: [{ id, title, by }], outside: [{ employee, tool, what, at }], elsewhere: [{ employee, connection }] }`
  - `kept`: pages someone else changed since, left alone. `outside`: tools used that may have changed things here; can't be undone. `elsewhere`: people whose work ran in another system, where nothing can be seen.
  - Please show `outside` and `elsewhere` before the button, so nobody thinks those were undone too.
- `POST /api/assignments/:id/undo` `{}` -> the same shape, done.

## New live events
`connection.changed {connection}`, `routine.waiting {routine, waiting}`, `assignment.undone {pages, files, lessons, suggestions}`. `library.changed` is unchanged.

## Practice office
Everything above works there except the connection test, which answers "The practice version can't reach other systems." (409). For something to look at, in demo/main.ts after the hires:

    const crew = co.connections.save(null, { name: 'Design crew', kind: 'a2a', url: 'http://localhost:9999' });
    const theo = co.hire({ name: 'Theo', title: 'Designer', department: co.departments()[3].id, connection: crew.id }); co.setSetup(theo.id, 'ready');
    const r = p.routines().find(r => r.trigger === 'hook'); for (const n of [1, 2, 3]) p.ring(r.hook, `{"order": ${n}}`, `order-${n}`);   // one starts, two wait
    k.shelve(null, { title: 'Who our readers are', body: 'A second text, so the page has a history.' });

# Safeguards

## GET /api/company, new fields
- `settings.holdSkills`: true or false. `settings.maxSteps`, `settings.maxMinutes`: for one turn, 0 for no limit. All three are saved with `PATCH /api/settings` and are already in COMPANY.rules and COMPANY.limits in public/views.js.
- `approvals[]`: `{ id, employee, assignment, command, reason, createdAt }`. Always a command, so say `<name> wants to run a command`. `askFirst`, `askKinds`, `tool` and `wants` are gone: nobody asks before acting any more.
- `heldSkills`: `[{ id, employee, name, action, text, at }]`, skills an agent wrote that wait for the owner. `action` is create, patch, delete and so on; show all of `text`. Answer with `POST /api/employees/:employee/held` `{ skill: id, yes }`. It takes a few seconds.
- `employees[].mixing`: null, or `{ level: "both"|"unknown", reads: [words], acts: [words], note }`. "both": reads outside content and can act on it. "unknown": works in another system, so it can't be seen. Show `note`. Most people on Hermes's usual tools are "both", so keep it quiet, not an alarm.
- `GET /api/assignments/:id`: `runs[].steps`, `runs[].stopReason` (null, cancel, pause, loop, steps or time).

A turn stopped at a limit arrives as an ordinary question ending in "OK to go on?". New events: `skill.held {skill, name}`, `skill.settled`.

# After the outside review
- `employees[].now` -> `{ state, label, why, since }`, and an `employee.state` event with the same and `was` on every change. The states are listed in the README under "For the office". `why` can hold words from agents or other systems: set it as text, never as HTML. Draw from this instead of `activity`.
- `needs: "signoff"` can also mean that a step needing the owner's OK was skipped, also on work inside a bigger job. The result starts with a line saying so. "Accept" takes it as it is.
- `budget.guessedCost` (dollars, deliberately high) and `budget.unpriced` (model names): work this month on models with no price. It counts toward the budget.
- `settings.quietMinutes`, 20 by default: a turn silent this long is stopped and tried again. 0 turns it off.
- In `settings.prices`, a model that isn't there has no known price; one at 0 is free.

# After the telemetry feedback
- `employees[].now.why` for `waiting-on-team` says who below is stuck and why ("Wes is waiting for your OK on "Headline": ..."), or is "" while all is moving. For `working` it names a tool that has been running quietly for over 5 minutes. `quietFor` is above 0 only while the state is `stalled`.
- `GET /api/assignments/:id/timeline`, from any piece of a job -> `{ id, now, startedAt, endedAt, pieces: [{ id, title, kind, to, depth, status, forOwner, createdAt, updatedAt }], turns: [{ id, assignment, employee, kind, status, verdict, error, model, tokens, cost, startedAt, endedAt, tools: [{ tool, input, error, startedAt, endedAt }] }], tokens, cost, unpriced, workMs }`. `endedAt` is null while the job runs. `cost` leaves out the models in `unpriced`.
- `jobTimeline(a)` in public/views.js draws it for any assignment. It loads when opened and refreshes itself while the job runs. Styles: `.gantt .lane .whole .whole-job` in public/style.css.
