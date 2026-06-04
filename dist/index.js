#!/usr/bin/env node
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
process.removeAllListeners('warning');
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const chalk_1 = __importDefault(require("chalk"));
const commander_1 = require("commander");
const agents_1 = require("./agents");
const antiPatterns_1 = require("./lib/antiPatterns");
const parser_1 = require("./parser");
const optimizer_1 = require("./optimizer");
const scorer_1 = require("./scorer");
const diff_1 = require("./diff");
const program = new commander_1.Command();
function loadPackageMetadata(cwd) {
    const packagePath = node_path_1.default.resolve(cwd, 'package.json');
    if (!node_fs_1.default.existsSync(packagePath)) {
        return {};
    }
    try {
        return JSON.parse(node_fs_1.default.readFileSync(packagePath, 'utf-8'));
    }
    catch {
        return {};
    }
}
function detectPackageManager(cwd) {
    if (node_fs_1.default.existsSync(node_path_1.default.resolve(cwd, 'bun.lockb')) || node_fs_1.default.existsSync(node_path_1.default.resolve(cwd, 'bun.lock'))) {
        return 'bun';
    }
    if (node_fs_1.default.existsSync(node_path_1.default.resolve(cwd, 'yarn.lock'))) {
        return 'yarn';
    }
    if (node_fs_1.default.existsSync(node_path_1.default.resolve(cwd, 'package-lock.json'))) {
        return 'npm';
    }
    return 'npm';
}
function detectInitTarget(cwd) {
    if (node_fs_1.default.existsSync(node_path_1.default.resolve(cwd, '.vscode'))) {
        return { agent: 'GitHub Copilot', path: '.github/copilot-instructions.md', format: 'markdown' };
    }
    if (node_fs_1.default.existsSync(node_path_1.default.resolve(cwd, '.cursor'))) {
        return { agent: 'Cursor', path: '.cursorrules', format: 'plain' };
    }
    return { agent: 'Claude Code', path: 'CLAUDE.md', format: 'markdown' };
}
function detectDependencies(metadata) {
    const allDependencies = {
        ...(metadata.dependencies ?? {}),
        ...(metadata.devDependencies ?? {}),
    };
    return Object.keys(allDependencies).sort();
}
function buildStarterContent(format, metadata, cwd) {
    const packageManager = detectPackageManager(cwd);
    const dependencies = detectDependencies(metadata);
    const stackLines = dependencies.length > 0 ? dependencies.map((dependency) => `- ${dependency}`) : ['- TODO: add your stack'];
    const testCommand = metadata.scripts?.test ?? 'TODO';
    const buildCommand = metadata.scripts?.build ?? 'TODO';
    const devCommand = metadata.scripts?.dev ?? 'TODO';
    if (format === 'plain') {
        return [
            'Stack',
            ...stackLines,
            `Tests: ${testCommand}`,
            `Package manager: ${packageManager}`,
            '',
            'Conventions',
            '- TODO: add your conventions',
            '',
            'Commands',
            `Build: ${buildCommand}`,
            `Dev: ${devCommand}`,
        ].join('\n');
    }
    return [
        '## Stack',
        ...stackLines,
        `- Tests: ${testCommand}`,
        `- Package manager: ${packageManager}`,
        '',
        '## Conventions',
        '- TODO: add your conventions',
        '',
        '## Commands',
        `- Build: ${buildCommand}`,
        `- Dev: ${devCommand}`,
    ].join('\n');
}
function runInit(cwd) {
    const target = detectInitTarget(cwd);
    const targetPath = node_path_1.default.resolve(cwd, target.path);
    if (node_fs_1.default.existsSync(targetPath)) {
        console.log(`Already exists: ${target.path}`);
        return;
    }
    const metadata = loadPackageMetadata(cwd);
    const content = buildStarterContent(target.format, metadata, cwd);
    node_fs_1.default.mkdirSync(node_path_1.default.dirname(targetPath), { recursive: true });
    node_fs_1.default.writeFileSync(targetPath, `${content}\n`, 'utf-8');
    console.log(`Created ${target.path}`);
    console.log('Run npx agentdiff to score it.');
}
function formatScoreLine(label, score) {
    const status = score >= 80 ? chalk_1.default.green('✓') : score >= 60 ? chalk_1.default.yellow('⚠') : chalk_1.default.red('✗');
    return `  ${label.padEnd(18)} ${String(score).padStart(3)}/100   ${status}`;
}
function collectIssues(result) {
    return result.scores.flatMap((score) => score.issues);
}
function buildAntiPatternSummary(issues) {
    const summaryOrder = [
        'ghost-path',
        'obvious-oracle',
        'contradiction-trap',
        'wall-of-text',
        'stale-snapshot',
        'rule-hoarder',
        'readme-dump',
        'format-mismatch',
    ];
    const summary = Object.fromEntries(summaryOrder.map((id) => [id, 0]));
    for (const issue of issues) {
        summary[issue.antiPattern.id] = (summary[issue.antiPattern.id] ?? 0) + 1;
    }
    return summary;
}
function getWorstAntiPattern(summary) {
    const orderedIds = [
        'ghost-path',
        'obvious-oracle',
        'contradiction-trap',
        'wall-of-text',
        'stale-snapshot',
        'rule-hoarder',
        'readme-dump',
        'format-mismatch',
    ];
    const severityRank = { low: 1, medium: 2, high: 3 };
    let worstId = null;
    let worstCount = 0;
    let worstSeverity = 0;
    for (const id of orderedIds) {
        const count = summary[id] ?? 0;
        if (count === 0) {
            continue;
        }
        const candidate = antiPatterns_1.ANTI_PATTERNS[id];
        const severityScore = severityRank[candidate.severity];
        if (count > worstCount || (count === worstCount && severityScore > worstSeverity)) {
            worstCount = count;
            worstSeverity = severityScore;
            worstId = id;
        }
    }
    return worstId;
}
function groupIssuesByAntiPattern(issues) {
    const groups = [];
    const byId = new Map();
    for (const issue of issues) {
        const existing = byId.get(issue.antiPattern.id);
        if (existing) {
            existing.push(issue);
            continue;
        }
        const group = [issue];
        byId.set(issue.antiPattern.id, group);
        groups.push(group);
    }
    return groups;
}
function formatIssueLine(issue) {
    const lineLabel = issue.line > 0 ? `L${String(issue.line).padEnd(3)}` : '—   ';
    return `     ${lineLabel} ${issue.message}`;
}
function printReport(result, optimizedPath, diffPath, optimizedLines) {
    const issues = collectIssues(result);
    console.log(chalk_1.default.gray('─────────────────────────────────────────'));
    console.log(`  ${chalk_1.default.bold('agentdiff')}  ${chalk_1.default.gray('v0.1.0')}`);
    console.log(chalk_1.default.gray('─────────────────────────────────────────'));
    console.log('');
    console.log(`  Analyzing: ${node_path_1.default.basename(result.file.path)} (${result.file.lineCount} lines)`);
    console.log('');
    console.log(`  ${chalk_1.default.bold('SCORES')}`);
    console.log(`  ${chalk_1.default.gray('──────')}`);
    for (const score of result.scores) {
        console.log(formatScoreLine(score.dimension, score.score));
    }
    console.log('');
    console.log(`  Overall: ${result.overall}/100`);
    console.log('');
    console.log(`  ${chalk_1.default.bold('ISSUES FOUND')}`);
    console.log(`  ${chalk_1.default.gray('────────────')}`);
    if (issues.length === 0) {
        console.log('  None');
    }
    else {
        for (const group of groupIssuesByAntiPattern(issues)) {
            const antiPattern = group[0].antiPattern;
            const header = `${antiPattern.emoji} ${antiPattern.name.toUpperCase()}  (${group.length} issue${group.length === 1 ? '' : 's'})`;
            console.log(`  ${chalk_1.default.bold(header)}`);
            for (const issue of group) {
                console.log(formatIssueLine(issue));
            }
            console.log('');
        }
        console.log(`  ${chalk_1.default.bold('FIX HINTS')}`);
        console.log(`  ${chalk_1.default.gray('────────')}`);
        for (const group of groupIssuesByAntiPattern(issues)) {
            const antiPattern = antiPatterns_1.ANTI_PATTERNS[group[0].antiPattern.id];
            console.log(`  ${antiPattern.emoji} ${antiPattern.name}: ${antiPattern.fix}`);
        }
    }
    if (optimizedPath || diffPath) {
        console.log('');
        console.log(`  ${chalk_1.default.bold('OPTIMIZATION')}`);
        console.log(`  ${chalk_1.default.gray('────────────')}`);
        if (optimizedPath) {
            console.log('  Calling Anthropic API to generate optimized version...');
            if (typeof optimizedLines === 'number') {
                const delta = optimizedLines - result.file.lineCount;
                const percent = result.file.lineCount === 0 ? 0 : Math.round((Math.abs(delta) / result.file.lineCount) * 100);
                const direction = delta <= 0 ? '↓' : '↑';
                console.log(`  Optimized file: ${optimizedLines} lines (${direction} ${Math.abs(delta)} lines, ${direction} ${percent}%)`);
            }
        }
        if (diffPath) {
            console.log(`  Diff saved to: ${diffPath}`);
        }
        if (optimizedPath) {
            console.log(`  Run with --write to apply changes.`);
        }
    }
    console.log('');
    console.log(chalk_1.default.gray('─────────────────────────────────────────'));
}
function toJson(result, optimizedPath, diffPath) {
    const issues = collectIssues(result);
    const antiPatternSummary = buildAntiPatternSummary(issues);
    const worstAntiPattern = getWorstAntiPattern(antiPatternSummary);
    return JSON.stringify({
        file: result.file.path,
        agent: result.file.agent,
        lineCount: result.file.lineCount,
        overall: result.overall,
        scores: result.scores,
        issues,
        antiPatternSummary,
        worstAntiPattern,
        optimized: result.optimized,
        optimizedPath,
        diffPath,
    }, null, 2);
}
function isLikelyErrorMessage(content) {
    const trimmed = content.trim();
    return trimmed.length === 0 || trimmed.length < 40 || /^error[:\s]/i.test(trimmed) || trimmed.includes('ANTHROPIC_API_KEY');
}
function writeSyncOutputs(results) {
    const synced = [];
    for (const config of agents_1.agentConfigs) {
        const output = results.get(config.name);
        const destination = node_path_1.default.resolve(process.cwd(), config.filePaths[0]);
        if (typeof output !== 'string' || isLikelyErrorMessage(output)) {
            synced.push({
                agent: config.name,
                path: config.filePaths[0],
                lines: 0,
                status: 'error',
            });
            continue;
        }
        node_fs_1.default.mkdirSync(node_path_1.default.dirname(destination), { recursive: true });
        const normalized = output.replace(/\r\n/g, '\n').trimEnd();
        node_fs_1.default.writeFileSync(destination, `${normalized}\n`, 'utf-8');
        synced.push({
            agent: config.name,
            path: config.filePaths[0],
            lines: normalized.split('\n').length,
            status: 'written',
        });
    }
    return synced;
}
function printSyncSummary(synced) {
    console.log(chalk_1.default.gray('─────────────────────────────────────────'));
    console.log(`  ${chalk_1.default.bold('agentdiff --sync results')}`);
    console.log(chalk_1.default.gray('─────────────────────────────────────────'));
    for (const item of synced) {
        const status = item.status === 'written' ? chalk_1.default.green('✓') : chalk_1.default.red('✗');
        console.log(`  ${status}  ${item.path.padEnd(30)} (${String(item.lines)} lines)`);
    }
    const writtenCount = synced.filter((item) => item.status === 'written').length;
    const failedCount = synced.length - writtenCount;
    console.log(chalk_1.default.gray('─────────────────────────────────────────'));
    if (failedCount === 0) {
        console.log(`  ${writtenCount} files written. All agents synced.`);
    }
    else {
        console.log(`  ${writtenCount} files written. ${failedCount} syncs failed.`);
    }
}
async function main() {
    program
        .name('agentdiff')
        .description('Audit and optimize your CLAUDE.md / AGENTS.md for AI coding agents')
        .option('-f, --file <path>', 'path to the context file')
        .option('--init', 'create a starter context file for the detected AI tool')
        .option('--no-optimize', 'skip the AI optimization step')
        .option('--write', 'write the optimized file to disk')
        .option('--json', 'output as JSON')
        .option('--sync', 'sync optimized context files to all supported agents')
        .parse(process.argv);
    const options = program.opts();
    if (options.init) {
        runInit(process.cwd());
        return;
    }
    const filePath = options.file ?? (0, parser_1.detectContextFile)();
    const parsed = (0, parser_1.parseContextFile)(filePath);
    if (options.sync) {
        const apiKey = process.env.ANTHROPIC_API_KEY;
        if (!apiKey) {
            console.error('ANTHROPIC_API_KEY not set. Run with --no-optimize to skip AI optimization, or set the key.');
            process.exit(1);
        }
        const optimizedMap = await (0, optimizer_1.optimizeForAll)(parsed.content, apiKey);
        const synced = writeSyncOutputs(optimizedMap);
        if (options.json) {
            console.log(JSON.stringify({ synced }, null, 2));
            return;
        }
        printSyncSummary(synced);
        return;
    }
    const scores = (0, scorer_1.scoreFile)(parsed);
    const overall = Math.round(scores.reduce((sum, score) => sum + score.score, 0) / scores.length);
    const result = { file: parsed, scores, overall };
    let optimized;
    let optimizedPath;
    let diffPath;
    if (options.optimize) {
        const apiKey = process.env.ANTHROPIC_API_KEY;
        if (!apiKey) {
            console.error('ANTHROPIC_API_KEY not set. Run with --no-optimize to skip AI optimization, or set the key.');
            process.exit(1);
        }
        const sourceConfig = (0, agents_1.getAgentConfigByName)(parsed.agent);
        if (!sourceConfig) {
            console.error(`Unsupported context file: ${parsed.path}`);
            process.exit(1);
        }
        optimized = await (0, optimizer_1.optimizeContextFile)(parsed.content, parsed.agent, sourceConfig, apiKey);
        if (optimized) {
            result.optimized = optimized;
            optimizedPath = node_path_1.default.join(node_path_1.default.dirname(parsed.path), 'AGENTS.md.optimized');
            if (options.write) {
                node_fs_1.default.writeFileSync(optimizedPath, `${optimized}\n`, 'utf-8');
            }
            diffPath = options.json ? (0, diff_1.writeDiff)(parsed, optimized, false) : (0, diff_1.writeAndPrintDiff)(parsed, optimized);
        }
    }
    if (options.json) {
        console.log(toJson(result, optimizedPath, diffPath));
        return;
    }
    printReport(result, optimizedPath, diffPath, optimized?.split(/\n/).length);
}
main().catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    process.exit(1);
});
//# sourceMappingURL=index.js.map