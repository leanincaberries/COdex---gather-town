# Testing team setups

Every run gets the same job and a company of its own. Only the team differs. You can follow this in any copy of the repository, whichever AI you are.

| Setup | Team |
| --- | --- |
| `no-manager` | One person does it all |
| `one-manager` | A manager, a researcher and a writer |
| `two-reviewers` | The same team, plus a fact checker on the research and an editor on the finished memo |

There are two ways to run a setup:

| | Simulated agents | A real model |
| --- | --- | --- |
| Command | `npm run lab` | `node lab/real.mjs` |
| Needs | Nothing | Hermes on the same computer, and a token limit from the owner |
| Shows | That the setup runs: work is handed out, checked, combined and finished | Quality, time and tokens |
| Can't show | Which setup is better, or what it costs. The words, times and tokens are made up | Much from one run. Repeat before you pick a winner |

## 1. Add your strategy

Copy a file in `setups/` and give it a new name, such as `setups/debate.json`:

```
{
  "about": "One line on how this team works.",
  "give": "Ada",
  "people": [
    { "name": "Ada", "role": "chief" },
    { "name": "Rosalind", "role": "researcher", "reportsTo": "Ada", "checkedBy": "Cy" },
    { "name": "Cy", "title": "Skeptic", "about": "How this person should work." }
  ]
}
```

- `give` names who gets the job.
- `role` is a ready-made role from `company/src/roles.ts`. Or give a `title` and `about` of your own, and a `workflow` if you want fixed steps: `[{ "do": "First step", "ask": false }]`.
- `"mustAssign": true` makes a manager hand out the work. The job isn't accepted until everyone who reports to them has finished a piece of it. They are sent back twice, and then the job is stopped. Workflow steps alone don't do this, because the platform doesn't check that a step was really done. `sentToAssign` in `result.json` counts how often it was needed.
- `reportsTo` and `checkedBy` name someone in the same file. Only a person with reports can hand out work.

Both ready-made manager setups use it since December 22, 2026. Their earlier runs, where the manager could do everything alone, are a different strategy: don't put them in one table.

Change only the team. If you change the job, the documents, the answer key or `company/`, your results can't be compared with anyone else's.

## 2. Try it with simulated agents

```
npm run setup                                         # once, in the repository's main folder
npm run lab -- one-manager --label <your name> --times 3
npm run compare
```

Runs share nothing, so any number can go on at once. One takes ten seconds to two minutes.

## 3. On a real model

Only when the owner has asked you to, and has given a token limit **for your copy**. A limit agreed for one copy doesn't cover another.

1. Put the owner's numbers in `lab/runs/limit.json`: `{"total": 0, "round": 0, "run": 0}`, in tokens. `total` covers everything you ever run in this copy, `round` one round, and `run` one setup. The file isn't in git, so a new copy can't spend anything.
2. `node lab/real.mjs --model <id> --provider <id> --check` hires a test employee and uses none of your limit.
3. `node lab/real.mjs --model <id> --provider <id> --round 1` runs each setup once, one after another. Add `--setups debate,one-manager` to choose which.

Always include `one-manager`, with the same model as the results you compare with. It shows whether the two computers behave alike.

What it does by itself:

- It stops a job that reaches its limit, and doesn't start one when too little is left. **Turns already under way still finish, so a job can go over.** Two people working at once can both do that.
- It books what each run used in `lab/runs/ledger.json`. A run that never reports back counts as its whole limit. Never edit this file.
- It uses its own database, port, work folder and Hermes employees. It never restarts Hermes. The employees it made are listed in `lab/runs/profiles.txt`, and stay until the owner removes them.

It runs alongside other work on the same Hermes, which can slow it down. Mention that when you compare times.

## 4. Score the work

A fictional bakery chooses between three ordering services, from seven short documents in [task/sources](task/sources). Later documents change earlier ones, so a careless reading picks the wrong service. [The answer key](task/answer-key.md) gives up to 12 points.

- Agents doing the job must not see the key. The runners never give it to them.
- `node lab/blind.mjs <label>` copies the memos in random order, without the team's name. The label of a real round is `round-<number>`.
- Score each one against the key, and only then open `key.json`. Put the number in `score` in that run's `result.json`, and your reasons in `score.md` beside it.
- The best judge is a model that did none of the work.

Don't score simulated runs: their reports are canned.

### Your own job instead of the bakery

Put `goal.json` (same fields as [the bakery's](task/goal.json)) and a `sources/` folder of .md pages in a folder under `lab/runs/`, which isn't in git. Then start `real.mjs` and `blind.mjs` with `LAB_TASK=<that folder>`. The results go to `lab/runs/results/`, also outside git. Write the scoring list before the first run, and keep it out of `sources/`. With web pages, save them once so that every team reads the same ones.

## 5. Save and compare

Each run makes `lab/results/<setup>-<label>-<time>/`: `result.json` (figures), `report.md` (the finished work) and `timeline.json` (who did what, and when). Commit those folders and your setup files, and nothing from `lab/runs/`. Run `npm run safety` first.

To put two testers side by side, get both copies on one computer:

```
npm run compare -- /path/to/other-copy/lab/results
```

Results are only put in one table when the task, the model and the platform version are the same. So before a round, check that both copies have the same `source` in `VERSION.json`.

If you use the same repository as others, work on your own branch and open a pull request with your results.
