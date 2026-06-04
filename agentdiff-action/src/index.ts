import * as core from '@actions/core';
import * as github from '@actions/github';
import { execSync } from 'node:child_process';

const MARKER = '<!-- agentdiff-action -->';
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

type AntiPattern = {
    id: string;
    name: string;
    emoji: string;
    severity: 'low' | 'medium' | 'high';
};

type Issue = {
    line: number;
    type: string;
    message: string;
    antiPattern?: AntiPattern;
};

type Score = {
    dimension: string;
    score: number;
};

type AgentdiffJson = {
    file: string;
    agent: string;
    lineCount: number;
    overall: number;
    scores: Score[];
    issues?: Issue[];
    optimized?: string;
};

function parseJsonOutput(raw: string): AgentdiffJson {
    const firstBrace = raw.indexOf('{');
    const lastBrace = raw.lastIndexOf('}');
    if (firstBrace === -1 || lastBrace === -1 || firstBrace >= lastBrace) {
        throw new Error('agentdiff did not return valid JSON output');
    }

    return JSON.parse(raw.slice(firstBrace, lastBrace + 1)) as AgentdiffJson;
}

function statusIcon(score: number): string {
    if (score >= 80) {
        return '✅';
    }

    if (score >= 60) {
        return '⚠️';
    }

    return '❌';
}

function mapAntiPattern(issue: Issue): AntiPattern {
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

function escapePipes(text: string): string {
    return text.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function buildIssuesRows(issues: Issue[]): string {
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

function buildComment(result: AgentdiffJson, postOptimized: boolean): string {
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
## 🛡️ agentdiff — Context File Score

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

*Run \`npx agentdiff --write\` locally to apply fixes. 
[agentdiff](https://github.com/kstij/agentdiff)*${optimizedSection}`;
}

async function getChangedFiles(client: ReturnType<typeof github.getOctokit>, owner: string, repo: string, pullNumber: number): Promise<string[]> {
    const files = await client.paginate(client.rest.pulls.listFiles, {
        owner,
        repo,
        pull_number: pullNumber,
        per_page: 100,
    });

    return files.map((file) => file.filename);
}

function matchesKnownContextFile(filePath: string): boolean {
    if (KNOWN_CONTEXT_FILES.has(filePath)) {
        return true;
    }

    return Array.from(KNOWN_CONTEXT_FILES).some((known) => filePath.endsWith(known));
}

async function postOrUpdateComment(client: ReturnType<typeof github.getOctokit>, owner: string, repo: string, issueNumber: number, body: string): Promise<void> {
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

async function run(): Promise<void> {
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
        const skipComment = `${MARKER}\n## 🛡️ agentdiff — Context File Score\n\nNo known context files changed in this PR. Skipping analysis.`;
        await postOrUpdateComment(client, owner, repo, pullNumber, skipComment);
        return;
    }

    const commandParts = ['npx', 'agentdiff', '--json'];
    if (fileInput) {
        commandParts.push('--file', fileInput);
    }
    if (!anthropicApiKey) {
        commandParts.push('--no-optimize');
    }

    const output = execSync(commandParts.join(' '), {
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
        core.setFailed(`agentdiff score ${result.overall} is below fail-below threshold ${failBelow}`);
    }
}

run().catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    core.setFailed(message);
});
