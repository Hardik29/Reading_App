# Three-agent team (replaces the 9-role team)

Date: 2026-12-08 · Owner: Hardik · Updates: `2026-12-07-agent-sprint-design.md` (Roles table)

## Intent and why

Too many agents, and every hand-off goes through the sprint master: brief, build, review, fix, re-review.
Cycle 2 Task 7 alone took 5 fix rounds and 4 reviews. The owner wants three agents with clear jobs so there
is less communication and less usage burned on hand-offs.

## Goals

- Three agents, defined once as files in `.claude/agents/`, used for every cycle from now on.
- Every role from the old team still covered.
- Same rules as before: `CLAUDE.md`, palette untouched, p5.brush only, checks only added, owner approves ideas.

## Non-goals / anti-goals

- Not an agent team where agents message each other (more tokens, harder to track).
- No drop in quality: work is still checked by an agent other than the one that built it.
- No idea becomes a task without owner approval.

## Approaches

| | How | Trade-off |
|---|---|---|
| **A. Three agent files (picked by owner)** | `.claude/agents/{worker,reviewer,researcher}.md`; hand-off through files (brief, report, review) | Same agents every session, easy to track; each round still passes through the sprint master |
| B. Agent team | Agents message each other directly | Fewer hops; more tokens, harder to track, availability unsure |
| C. No files | General agents with prompts in the spec | Least setup; prompts rewritten each time, roles drift |

## Roles (owner decided the three jobs; mapping of old roles is my call)

| Agent | Job (owner's words) | Old roles | Model / tools (my call) |
|---|---|---|---|
| Sprint master | main session | sprint master | Opus. Board, merge, push, owner questions, runs full `check.py` (~9 min, too long for subagent Bash) |
| **worker** | whole software development except testing | architect, developer, junior dev, lead designer | Sonnet default; sprint master may override to Opus for hard bugs. All tools, p5-brush skill. Writes the failing test first for its own change (TDD), focused checks only |
| **reviewer** | review + testing | principal engineer, tester 1, tester 2 | Opus. Reads diff, runs focused checks, phone + laptop screenshots, may add checks in `tests/`, never edits product code. Verdict: pass / send back (max 2 rounds, then owner decides) |
| **researcher** | continuously find where we can improve | researcher, ADHD reader persona | Sonnet. Web search (generic queries only, no project data) + Playwright on the app. Findings to board (Research / Reader reports, status Proposed), Hinglish |

## Cycle (owner picked "with every cycle")

1. Sprint master writes the brief from approved board tasks.
2. Worker builds and writes `task-N-report.md`; at the same time researcher starts and runs in parallel.
3. Reviewer reviews + tests, writes `task-N-review.md`: pass or send back to worker.
4. Sprint master runs full `check.py`, commits/merges, updates board.
5. Researcher's report lands at cycle end; owner approves which findings become tasks.

## Left to the builder

Exact wording of the three agent prompts, board column use, file names of review files.

## Calls I made (owner may correct)

- Lead designer goes into worker, ADHD reader into researcher.
- Models as in the table.
- First use: the paused Cycle 2 final fix wave (worker fixes, reviewer reviews). Researcher starts with Cycle 3.
