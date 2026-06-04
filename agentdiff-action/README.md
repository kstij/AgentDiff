# agentdiff-action

Score your AI agent context files on every PR.

### Usage

Add to `.github/workflows/agentdiff.yml`:

```yaml
name: agentdiff
on:
  pull_request:
    paths:
      - 'CLAUDE.md'
      - 'AGENTS.md'
      - '.cursorrules'
      - '.windsurfrules'
      - '.github/copilot-instructions.md'
      - 'CONVENTIONS.md'
      - '.clinerules'

jobs:
  agentdiff:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: kstij/agentdiff-action@v1
        with:
          github-token: ${{ secrets.GITHUB_TOKEN }}
          anthropic-api-key: ${{ secrets.ANTHROPIC_API_KEY }}
          fail-below: 60
```

### Inputs

| Input | Required | Default | Description |
|---|---|---|---|
| `github-token` | Yes | `${{ github.token }}` | GitHub token for posting PR comments |
| `anthropic-api-key` | No | - | Anthropic key for optimization suggestions |
| `file` | No | auto-detect | Path to context file |
| `fail-below` | No | `0` | Fail action when score is below threshold |
| `post-optimized` | No | `false` | Include optimized output in comment |

### Outputs

| Output | Description |
|---|---|
| `score` | Overall agentdiff score (0-100) |
| `agent` | Detected agent type |

### Anti-pattern names reference

| Name | Meaning |
|---|---|
| 👻 Ghost Path | Hardcoded file paths that are probably stale |
| 🔮 Obvious Oracle | Rules the LLM already knows by default |
| ⚡ Contradiction Trap | Two rules that directly conflict |
| 📚 Readme Dump | Pasted entire README as context |
| 🗄️ Rule Hoarder | Every past mistake became a rule, none removed |
| 📸 Stale Snapshot | Pinned versions, sprint references, old dates |
| 🧱 Wall of Text | 200+ lines with no structure |
| 🔧 Format Mismatch | Markdown in a file that does not support it |

[![agentdiff](https://img.shields.io/badge/agentdiff-scored-brightgreen)](https://github.com/kstij/agentdiff)
