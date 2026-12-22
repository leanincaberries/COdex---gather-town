# What changed

Newest first. The code itself is the final word.

## December 22, 2026, team tests on a real model

- `lab/real.mjs` runs the team setups on a real model through Hermes, within a token limit the owner sets. It is tested against a stand-in for Hermes.
- The model check now asks Hermes for a fresh list and waits up to a minute, because a new employee's first list can be incomplete.
- The team tests can use a private job in place of the bakery, kept out of git. Work folders no longer name the setup, so memos can't give it away.
- Managers in the team tests now have to hand out work. In a first real round they did every job alone. A result is refused until each person who reports to them has finished a piece (`mustAssign` in the setup file).
- `lab/blind.mjs` prepares memos for scoring without names. The platform's own code is unchanged.

## December 22, 2026, first copy in this repository

Since the zip of 17:52 UTC the same day:

- A **Keys** page, with a separate key for each helper that runs the company. The record now says who made each change, with old and new values.
- Clearing a job's token limit lets it carry on, and approvals are recorded correctly.
- A list to choose models from, taken from the services the owner's Hermes has.
- Today's backup is refreshed every hour.
- Practice companies you can start by command, and tests of team setups in `lab/`.

## December 22, 2026, zip of 17:52 UTC

- Agents work on their own by default.
- One turn stops at 150 steps or 60 minutes, when it goes in circles, or after 20 minutes of silence.
- Waiting for an answer or an OK is enforced in code.
- Hermes's own helpers and timers are off by default.
- Models with no price count toward the budget, at a high estimate.
- Agents from other systems, through A2A, LangGraph or an OpenAI-style service.
- Automation calls wait their turn instead of being lost.
- Library history, undo for failed jobs, and better library search.
- A folder for each job, a timeline for a whole job, and one state for each person with a reason.
- Menus for every feature on the command screen, an Organization page, a recruiter, the 2D map button and **Walk the floor**.

Looked at and not planned: a reviewer agent that approves risky actions, freedom earned tool by tool, fixed forms for reports, and dry-run replays.
