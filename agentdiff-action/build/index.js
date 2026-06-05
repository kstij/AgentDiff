"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const core = __importStar(require("@actions/core"));
const github = __importStar(require("@actions/github"));
const node_child_process_1 = require("node:child_process");
const MARKER = '<!-- rulox-action -->';
const KNOWN_CONTEXT_FILES = new Set([
    'CLAUDE.md',
    'AGENTS.md',
    '.cursorrules',
    'cursor.rules',
    '.windsurfrules',
    '.github/copilot-instructions.md',
    'CONVENTIONS.md',
    '.clinerules',
]);
function parseJsonOutput(raw) {
    const firstBrace = raw.indexOf('{');
    const lastBrace = raw.lastIndexOf('}');
    if (firstBrace === -1 || lastBrace === -1 || firstBrace >= lastBrace) {
        throw new Error('rulox did not return valid JSON output');
    }
    return JSON.parse(raw.slice(firstBrace, lastBrace + 1));
}
function statusIcon(score) {
    if (score >= 80) {
        return '✅';
    }
    if (score >= 60) {
        return '⚠️';
    }
    return '❌';
}
function mapAntiPattern(issue) {
    if (issue.antiPattern) {
        return issue.antiPattern;
    }
    if (issue.type === 'staleness') {
        if (/src\/|\.ts|\.js|\.py|\.tsx|\.jsx/i.test(issue.message)) {
            return { id: 'ghost-path', name: 'Ghost Path', emoji: '👻', severity: 'high' };
        }
        return { id: 'stale-snapshot', name: 'Stale Snapshot', emoji: '📸', severity: 'medium' };
    }
    if (issue.type === 'redundancy' || issue.type === 'vague' || issue.type === 'vagueness') {
        return { id: 'obvious-oracle', name: 'Obvious Oracle', emoji: '🔮', severity: 'medium' };
    }
    if (issue.type === 'contradiction') {
        return { id: 'contradiction-trap', name: 'Contradiction Trap', emoji: '⚡', severity: 'high' };
    }
    if (issue.type === 'length') {
        if (/\b(2\d\d|[3-9]\d\d|\d{4,})\b/.test(issue.message)) {
            return { id: 'wall-of-text', name: 'Wall of Text', emoji: '🧱', severity: 'high' };
        }
        return { id: 'rule-hoarder', name: 'Rule Hoarder', emoji: '🗄️', severity: 'medium' };
    }
    return { id: 'obvious-oracle', name: 'Obvious Oracle', emoji: '🔮', severity: 'medium' };
}
function escapePipes(text) {
    return text.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}
function buildIssuesRows(issues) {
    if (issues.length === 0) {
        return '| - | - | - | No issues found |';
    }
    return issues
        .map((issue) => {
        const antiPattern = mapAntiPattern(issue);
        const line = issue.line > 0 ? `L${issue.line}` : '-';
        return `| ${line} | ${issue.type} | ${antiPattern.emoji} ${antiPattern.name} | ${escapePipes(issue.message)} |`;
    })
        .join('\n');
}
function buildComment(result, postOptimized) {
    const scoreRows = result.scores
        .map((score) => `| ${score.dimension} | ${score.score}/100 | ${statusIcon(score.score)} |`)
        .join('\n');
    const issues = result.issues ?? [];
    const issuesRows = buildIssuesRows(issues);
    const fileName = result.file.split('/').pop() ?? result.file;
    const optimizedSection = postOptimized && result.optimized
        ? `\n---\n\n### ✨ Optimized Draft\n\n\n\`\`\`markdown\n${result.optimized}\n\`\`\`\n`
        : '';
    return `${MARKER}
## 🛡️ rulox — Context File Score

**File:** \`${fileName}\` &nbsp;|&nbsp; **Agent:** ${result.agent} &nbsp;|&nbsp; **Lines:** ${result.lineCount}

| Dimension | Score | Status |
|---|---|---|
${scoreRows}

### Overall: ${result.overall}/100

---

### 🚨 Issues Found

| Line | Type | Anti-pattern | Message |
|---|---|---|---|
${issuesRows}

---

<details>
<summary>📖 Anti-pattern reference</summary>

| Name | Meaning |
|---|---|
| 👻 Ghost Path | Hardcoded file paths that are probably stale |
| 🔮 Obvious Oracle | Rules the LLM already knows by default |
| ⚡ Contradiction Trap | Two rules that directly conflict |
| 📚 Readme Dump | Pasted entire README as context |
| 🗄️ Rule Hoarder | Every past mistake became a rule, none removed |
| 📸 Stale Snapshot | Pinned versions, sprint references, old dates |
| 🧱 Wall of Text | 200+ lines with no structure |
</details>

---

*Run \`npx rulox --write\` locally to apply fixes. 
[rulox](https://github.com/kstij/rulox)*${optimizedSection}`;
}
async function getChangedFiles(client, owner, repo, pullNumber) {
    const files = await client.paginate(client.rest.pulls.listFiles, {
        owner,
        repo,
        pull_number: pullNumber,
        per_page: 100,
    });
    return files.map((file) => file.filename);
}
function matchesKnownContextFile(filePath) {
    if (KNOWN_CONTEXT_FILES.has(filePath)) {
        return true;
    }
    return Array.from(KNOWN_CONTEXT_FILES).some((known) => filePath.endsWith(known));
}
async function postOrUpdateComment(client, owner, repo, issueNumber, body) {
    const comments = await client.paginate(client.rest.issues.listComments, {
        owner,
        repo,
        issue_number: issueNumber,
        per_page: 100,
    });
    const existing = comments.find((comment) => typeof comment.body === 'string' && comment.body.includes(MARKER));
    if (existing) {
        await client.rest.issues.updateComment({
            owner,
            repo,
            comment_id: existing.id,
            body,
        });
        return;
    }
    await client.rest.issues.createComment({
        owner,
        repo,
        issue_number: issueNumber,
        body,
    });
}
async function run() {
    const githubToken = core.getInput('github-token', { required: true });
    const anthropicApiKey = core.getInput('anthropic-api-key');
    const fileInput = core.getInput('file');
    const failBelow = Number.parseInt(core.getInput('fail-below') || '0', 10);
    const postOptimized = (core.getInput('post-optimized') || 'false').toLowerCase() === 'true';
    const context = github.context;
    if (!context.payload.pull_request) {
        core.info('Not a pull_request event; skipping.');
        return;
    }
    const owner = context.repo.owner;
    const repo = context.repo.repo;
    const pullNumber = context.payload.pull_request.number;
    const client = github.getOctokit(githubToken);
    const changedFiles = await getChangedFiles(client, owner, repo, pullNumber);
    const changedContextFiles = changedFiles.filter(matchesKnownContextFile);
    if (!fileInput && changedContextFiles.length === 0) {
        const skipComment = `${MARKER}\n## 🛡️ rulox — Context File Score\n\nNo known context files changed in this PR. Skipping analysis.`;
        await postOrUpdateComment(client, owner, repo, pullNumber, skipComment);
        return;
    }
    const commandParts = ['npx', 'rulox', '--json'];
    if (fileInput) {
        commandParts.push('--file', fileInput);
    }
    if (!anthropicApiKey) {
        commandParts.push('--no-optimize');
    }
    const output = (0, node_child_process_1.execSync)(commandParts.join(' '), {
        encoding: 'utf-8',
        env: {
            ...process.env,
            ...(anthropicApiKey ? { ANTHROPIC_API_KEY: anthropicApiKey } : {}),
        },
    });
    const result = parseJsonOutput(output);
    const comment = buildComment(result, postOptimized);
    await postOrUpdateComment(client, owner, repo, pullNumber, comment);
    core.setOutput('score', String(result.overall));
    core.setOutput('agent', result.agent);
    if (Number.isFinite(failBelow) && failBelow > 0 && result.overall < failBelow) {
        core.setFailed(`rulox score ${result.overall} is below fail-below threshold ${failBelow}`);
    }
}
run().catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    core.setFailed(message);
});
