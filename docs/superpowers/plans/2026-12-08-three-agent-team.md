# Three-agent team Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Define the worker, reviewer and researcher agents as Claude Code subagent files.

**Architecture:** One markdown file per agent in `.claude/agents/` (YAML frontmatter + system prompt). Hand-off through files in the cycle's SDD folder: brief -> `task-N-report.md` -> `task-N-review.md`.

**Tech Stack:** Claude Code subagent files.

**Spec:** `docs/superpowers/specs/2026-12-08-three-agent-team-design.md`

## Global Constraints

- Every agent follows `CLAUDE.md`: palette in `css/scenes.css` untouched, p5.brush only (no box, blur, glow), easy code, ask when unsure.
- Text the owner reads is Hinglish; code, comments, commits, paths English.
- Checks only added, never loosened. Full `python tests/check.py` is run by the sprint master only.
- No subagents inside agents. Replies to the sprint master under 10 lines.
- Models: worker `sonnet`, reviewer `opus`, researcher `sonnet`.

## Review Focus

- Reviewer edits product code: prompt forbids it; only `tests/` and its review file.
- Researcher sends project data in web queries: prompt says generic queries only.
- Researcher turns an idea into a task: prompt says board status `Proposed` only.
- Worker runs full check.py and it gets backgrounded: prompt says focused checks only.

---

### Task 1: Agent files

**Files:**
- Create: `.claude/agents/worker.md`, `.claude/agents/reviewer.md`, `.claude/agents/researcher.md`
- Test: frontmatter check (command below)

- [ ] **Step 1:** Write the three files. Frontmatter: `name`, `description`, `model`; reviewer `tools: Read, Grep, Glob, Bash, Edit, Write`; researcher `tools: Read, Grep, Glob, Bash, Write, WebSearch, WebFetch`; worker all tools + `skills: p5-brush`.
- [ ] **Step 2:** Verify: `python -c` script parses each frontmatter and asserts name matches file name and model is set. Expected: `agents ok`.
- [ ] **Step 3:** Commit `chore: worker, reviewer and researcher agents`.
