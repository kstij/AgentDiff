# agentdiff

One source of truth for all your AI coding agents.

Most teams use multiple AI coding tools - Claude Code, Cursor, Copilot, Windsurf. Each has its own context file format. `agentdiff` audits your context file and can sync an optimized version to every agent in one command.

It flags contradictions, stale references, vague rules, and format mismatches, then generates a tighter version that is easier for coding agents to follow. Bloated instructions cost real time and reduce task success; an ETH Zurich study cited by the project notes that oversized AGENTS.md-style guidance can raise cost by 20%+.

## Install

```bash
npx agentdiff
```

## Usage

```bash
npx agentdiff
npx agentdiff --file ./CLAUDE.md
npx agentdiff --no-optimize
npx agentdiff --write
npx agentdiff --json
npx agentdiff --sync
```

### Sync to all agents at once

```bash
npx agentdiff --sync
```

Reads your existing context file, generates an optimized version for each AI coding agent, and writes all files to the correct paths.

Files written:

```text
CLAUDE.md
.cursorrules
.windsurfrules
.github/copilot-instructions.md
AGENTS.md
CONVENTIONS.md
.clinerules
```

## Scoring

| Dimension | What it checks |
| --- | --- |
| Length | Line count and file size pressure |
| Contradictions | Conflicting instructions such as always/never, use/don't use, prefer/avoid |
| Staleness | Hardcoded paths, version pins, dependency versions, and temporal references |
| Specificity | Rewards concrete commands and examples, penalizes vague advice |
| Redundancy | Removes rules that are already default LLM behavior |
| Format Compliance | Checks agent-specific formatting limits and markdown quirks |

## Anti-patterns

agentdiff names what it finds. Because named things get fixed.

| | Name | What it means |
|---|---|---|
| 👻 | Ghost Path | Hardcoded file paths that are probably stale |
| 🔮 | Obvious Oracle | Rules the LLM already knows by default |
| ⚡ | Contradiction Trap | Two rules that directly conflict |
| 📚 | Readme Dump | Entire README pasted as context |
| 🗄️ | Rule Hoarder | Every mistake became a rule, none removed |
| 📸 | Stale Snapshot | Pinned versions, sprint refs, old dates |
| 🧱 | Wall of Text | 200+ lines - agent ignores the middle |
| 🔧 | Format Mismatch | Markdown in a file that does not support it |

## Supported Agents

| Agent | File | Token limit | Markdown |
|---|---|---|---|
| Claude Code | CLAUDE.md | 2,000 | ✅ |
| Cursor | .cursorrules | 2,000 | ❌ |
| Windsurf | .windsurfrules | 6,000 | ✅ |
| GitHub Copilot | .github/copilot-instructions.md | 8,000 | ✅ |
| Devin / OpenHands | AGENTS.md | 2,000 | ✅ |
| Aider | CONVENTIONS.md | 1,500 | ✅ |
| Cline | .clinerules | 4,000 | ❌ |

## Example output

```text
─────────────────────────────────────────
  agentdiff  v0.1.0
─────────────────────────────────────────

  Analyzing: CLAUDE.md (84 lines)

  SCORES
  ──────
  Length            72/100   ⚠
  Contradictions   100/100   ✓
  Staleness         60/100   ✗
  Specificity       85/100   ✓
  Redundancy        40/100   ✗
  Format Compliance 80/100   ✓

  Overall: 71/100

  ISSUES FOUND
  ────────────
  [staleness]    L23  Hardcoded path "src/utils/helpers.ts" — likely stale
  [redundancy]   L12  "don't break existing tests" — LLM default, remove

  OPTIMIZATION
  ────────────
  Calling Anthropic API to generate optimized version...
  Optimized file: 51 lines (↓ 33 lines, ↓ 39%)

  Diff saved to: CLAUDE.md.diff
  Run with --write to apply changes.

─────────────────────────────────────────
```

## Badges

[![npm version](https://img.shields.io/npm/v/agentdiff.svg)](https://www.npmjs.com/package/agentdiff)
[![license](https://img.shields.io/npm/l/agentdiff.svg)](LICENSE)
