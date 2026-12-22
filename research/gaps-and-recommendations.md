# Hybrid agent platform blueprint: what to use

Dec 22, 2026

The [blueprint](https://hybrid-agent-management-platform-xyo5.pages.grok.bot/) supports the design you already have: your own platform owns the company, and Hermes does the work behind a replaceable connection. Borrow five of its safeguards. Skip its advice to build a second agent engine and connect more frameworks.

**Update, December 22:** safeguards 2 to 5 are now in the platform’s code, along with undo for failed jobs, review of skills Hermes writes itself (off by default), agents from other systems, and the README corrections. The sections below describe the platform as it was before that. The first, asking before anything leaves the company, was built and then removed at the owner’s request so that agents can work on their own.

## What to add, in order

The first two matter before any employee works with real accounts.

1. **Ask you before anything leaves the company.** The blueprint sorts actions by risk and stops for approval before sending, publishing, paying or deleting. Today your approvals depend on Hermes, which by default checks risky shell commands and [lets other tools, including message sending, run without asking](https://hermesagent.com/docs/user-guide/security). Hermes has a per-tool “ask” setting, so the platform can turn it on for each employee it sets up.
2. **Cap a single run.** Token and dollar limits are only checked between turns, so one long turn can overshoot them. A run that goes quiet for 10 minutes is flagged but not stopped. Add a maximum number of steps and a maximum time per run. Hermes has a step limit, and its [example settings](https://raw.githubusercontent.com/NousResearch/hermes-agent/main/cli-config.yaml.example) list the default as unlimited.
3. **Stop losing triggers.** If another app calls an automation while its last job is still open, the new event is dropped. I confirmed this by running the code. Queue the event instead, and ignore exact repeats.
4. **Keep a history of shared knowledge.** Any employee can overwrite a library page, and the old text is gone. I confirmed this too. Keep old versions, show who changed what, and let you undo it. Hermes also [writes its own skills without review by default](https://hermesagent.com/docs/user-guide/configuration), so turn that review on.
5. **Separate reading strangers’ content from acting.** Someone who reads web pages or incoming email can be tricked by instructions hidden in them. Warn when one employee can both read outside content and send or change things, and suggest splitting the job in two.

## What you already have

Most of the blueprint’s first phase, which it schedules for weeks 1 to 6, is already in your platform’s code.

| Blueprint asks for | Your platform today |
| --- | --- |
| Company rules kept separate from the agent engine | Built. Hermes sits behind one small connection that could be swapped |
| Fixed steps for routine work, managers for open-ended work | Built, as workflows and plans |
| One owner per task, with a path for escalation | Built. Unanswered questions reach you |
| Limits on endless delegation and repeated actions | Built, but looser: 6 levels deep against its 3, and 8 repeats against its 3 |
| Stop one job, one person or everyone | Built |
| Retries and a backup model | Built, with 3 attempts |
| Short handoffs instead of whole conversations | Built. Reports and named files are passed on |
| Go back to an earlier employee setup | Built |
| Test a change before it goes live | Partly. Tryouts compare models or people, but nothing requires one |
| Undo what a failed job already changed | Missing |

## What to skip

The blueprint is written for a larger business with several teams. You are one person running Hermes on your own computer.

- **A second, home-built agent engine.** It wants this to handle 80% of the work, but gives no evidence for that figure. Hermes already does the job.
- **Connections to LangGraph, CrewAI, OpenAI and Microsoft.** Add one only when a specific employee needs something Hermes can’t do.
- **Postgres and cloud storage, company-wide audit exports and two-person approvals.** Your single database file suits one owner.
- **Agents that talk freely to each other.** The blueprint also advises against this as a default.

**Worth revisiting later:** it says agents should never hold permanent keys. Your setup copies your default agent’s keys to each new employee. That is a reasonable start on your own computer, but give employees separate, limited keys before connecting email, payments or customer data.

## Fact check

The product news mostly holds up. The numbers have no sources, so treat them as opinion.

| Claim | Finding |
| --- | --- |
| Microsoft archived AutoGen in favor of Agent Framework | Confirmed by the [AutoGen page](https://github.com/microsoft/autogen). I could not confirm the “late 2026” date |
| Agent Framework for Go is in preview | Confirmed: [public preview since July 10, 2026](https://devblogs.microsoft.com/go/microsoft-agent-framework-for-go-public-preview/) |
| Relying on one framework “guarantees a rewrite every 6–12 months” | Unsupported. AutoGen is one example, not proof |
| Every agent engine can pause and resume from a saved point | Not shown for Hermes. Its [run controls](https://hermesagent.com/docs/user-guide/features/api-server) cover stop, steer and approve, with no saved points or per-run budget |
| The OpenTelemetry format for agent activity should be mandatory | Too strong. It was [still marked as in development](https://www.dash0.com/knowledge/opentelemetry-genai-semantic-conventions-explained) in September 2026 |
| The A2A agent-to-agent standard uses JSON-RPC | Incomplete. [Version 1.0](https://raw.githubusercontent.com/a2aproject/A2A/main/docs/whats-new-v1.md) defines three formats |
| Pass short summaries and file links, not whole conversations | Supported by [Anthropic’s engineering team](https://www.anthropic.com/engineering/multi-agent-research-system), which also reports multi-agent systems using about 15 times the tokens of a chat |
| Teams of agents fail through weak design and handoffs | Broadly supported by [a study of about 150 agent runs](https://arxiv.org/html/2503.13657v1). It also names weak checking of results |
| 80% of work, under 1,500 lines of code, $100 burned in minutes | No source given |

## Correct your setup notes

Your platform’s README suggests running Hermes commands in Docker for stronger protection. Hermes [skips its dangerous-command checks in Docker](https://hermesagent.com/docs/user-guide/security), so those approval requests would stop reaching you. Its default mode also lets an AI model approve low-risk commands and refuse dangerous ones, so you don’t see every request. The README should say both.

## Limits of this review

- The Hermes findings come from its current documentation, not from your installed copy. Check that your version has the per-tool “ask” setting before relying on it.
- The comparison comes from reading the code, plus a short test of the trigger and library problems. Nothing in the platform was changed.
