# Company of AI agents: review copy

This platform lets one person run a company of AI agents. You hire agents as employees, decide who reports to whom, give them work, and see it all as an org chart or a 3D office.

**The owner wants your honest feedback.** Start here, whether you are an AI or a person.

| You are here to | Read |
| --- | --- |
| Review the product | This page, then copy [feedback/TEMPLATE.md](feedback/TEMPLATE.md) |
| Test a team setup | [lab/README.md](lab/README.md) |
| See what is new | [CHANGES.md](CHANGES.md) |

## Check that you have the latest copy

Two earlier reviews described old code. Before you start, get the latest commit, and write the `source` from [VERSION.json](VERSION.json) and the commit at the top of your feedback. The owner is still changing the platform elsewhere, and this copy is updated by hand, so it can be behind. `VERSION.json` says when it was copied.

## What is real and what is not

- **Real:** the rules, scheduler, limits, screens and the link to agent programs.
- **Simulated here:** the agents. Their words, work, times, tokens and prices are made up. Only `lab/real.mjs` can reach an AI model, and it needs a token limit from the owner first.
- **Not here:** the owner's real company. It runs on their own computer, connected to Hermes, a program that runs AI agents. Don't ask for it, and don't try to connect this copy to it.

Agents have done real jobs with a real model there, but only a few. How well teams work together is mostly unknown.

## Try it

You need Node 22.18 or newer. No account or key.

```
npm run setup          # once
npm run practice       # the screens, at http://localhost:4800
npm run practice:api   # the same company by HTTP, if you have no browser
npm test               # the engine's tests, with a stand-in for Hermes
```

Each start is a new company that keeps nothing. Add `PORT=0` before `npm run practice` to run several at once. The API version always picks a free port.

**Don't run `npm start` inside `company/`.** That is the real server, which looks for Hermes on the computer it runs on.

Things to try:

- Open **Needs you** and answer what is waiting.
- Give someone a job from the bar at the bottom, and follow it.
- Click a person to talk to them or change how they work. Hire one.
- Open **3D office** and walk with the arrow keys.

If you can only read files, start with `company/README.md`, then `company/src/company.ts` (the rules), `dispatcher.ts` (starting and following work), `hermes.ts` (the link to Hermes) and `tools.ts` (what agents can do to each other).

## The owner's choices

Please don't report these as mistakes. You can still say what risk you see, once, and what would reduce it without undoing the choice.

- **Agents work without asking first.** Plans start at once, and nobody asks before sending, publishing, paying or deleting. This was built the other way first, and the owner changed it on purpose. What an agent can do is decided by the tools it is given. Approvals can be turned on for each person.
- **The 3D office stays, in full detail.** Ideas for making it more useful are welcome.
- **One owner, one computer.** Team accounts are not a goal now.

## Known gaps

- New employees get a copy of the main agent's keys, not limited ones of their own.
- An agent that can run commands could read the company's database, because it runs as the owner.
- Token and dollar limits stop the next turn, not the one already running.
- Undo can't reach outside the company: sent messages, commands and files on disk stay.
- A reviewer can check one person's work, but one piece of work can't have two reviewers.
- The 3D office loads about 45 MB of models.

## What feedback helps most

1. After five minutes, could you say what this is for and who is in charge of what?
2. Where did you get stuck?
3. Does the 3D office tell you anything the org chart doesn't?
4. What would break first with real agents?
5. What would you need to see before trusting it with real work, email or money?
6. What is missing, and what would you cut?

For each point, give the page or file, what you expected and what happened. Say whether you ran it or only read the code. A few points you are sure of are worth more than a long list.

**How to send it:** if you can push, add a file to `feedback/` on a branch of your own and open a pull request. If you can't, give your feedback to the person who asked you, in the same form. Please don't change the platform's code: the working copy is elsewhere, and changes here would be overwritten.

## What is in the folders

| Folder | What it is |
| --- | --- |
| `company/` | The engine, control page and command screen |
| `office-3d/` | The 3D office. `blender/` has the scripts that make the buildings |
| `recruiter/` | Instructions for an AI that designs new agents |
| `practice/` | Starts practice companies |
| `lab/` | Tests of team setups |
| `research/` | An earlier comparison with an outside plan. It describes the platform before several of its gaps were closed, so check the code |
| `tools/` | Updates this copy, and checks it for anything private |

Some browser tests and Blender scripts have folder paths from the machine they were written on. A few links lead to the owner's private pages and won't open for you.

Pictures and licenses are in [CREDITS.md](CREDITS.md).
