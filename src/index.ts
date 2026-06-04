#!/usr/bin/env node
process.removeAllListeners('warning');
import fs from 'node:fs';
import path from 'node:path';
import chalk from 'chalk';
import { Command } from 'commander';
import { agentConfigs, getAgentConfigByName } from './agents';
import { ANTI_PATTERNS } from './lib/antiPatterns';
import { detectContextFile, parseContextFile } from './parser';
import { optimizeContextFile, optimizeForAll } from './optimizer';
import { scoreFile } from './scorer';
import { writeAndPrintDiff, writeDiff } from './diff';
import { AnalysisResult, Issue, SyncResult } from './types';

const program = new Command();

type PackageMetadata = {
    name?: string;
    description?: string;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    scripts?: Record<string, string>;
};

function loadPackageMetadata(cwd: string): PackageMetadata {
    const packagePath = path.resolve(cwd, 'package.json');
    if (!fs.existsSync(packagePath)) {
        return {};
    }

    try {
        return JSON.parse(fs.readFileSync(packagePath, 'utf-8')) as PackageMetadata;
    } catch {
        return {};
    }
}

function detectPackageManager(cwd: string): string {
    if (fs.existsSync(path.resolve(cwd, 'bun.lockb')) || fs.existsSync(path.resolve(cwd, 'bun.lock'))) {
        return 'bun';
    }

    if (fs.existsSync(path.resolve(cwd, 'yarn.lock'))) {
        return 'yarn';
    }

    if (fs.existsSync(path.resolve(cwd, 'package-lock.json'))) {
        return 'npm';
    }

    return 'npm';
}

function detectInitTarget(cwd: string): { agent: string; path: string; format: 'markdown' | 'plain' } {
    if (fs.existsSync(path.resolve(cwd, '.vscode'))) {
        return { agent: 'GitHub Copilot', path: '.github/copilot-instructions.md', format: 'markdown' };
    }

    if (fs.existsSync(path.resolve(cwd, '.cursor'))) {
        return { agent: 'Cursor', path: '.cursorrules', format: 'plain' };
    }

    return { agent: 'Claude Code', path: 'CLAUDE.md', format: 'markdown' };
}

function detectDependencies(metadata: PackageMetadata): string[] {
    const allDependencies = {
        ...(metadata.dependencies ?? {}),
        ...(metadata.devDependencies ?? {}),
    };

    return Object.keys(allDependencies).sort();
}

function buildStarterContent(format: 'markdown' | 'plain', metadata: PackageMetadata, cwd: string): string {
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

function runInit(cwd: string): void {
    const target = detectInitTarget(cwd);
    const targetPath = path.resolve(cwd, target.path);

    if (fs.existsSync(targetPath)) {
        console.log(`Already exists: ${target.path}`);
        return;
    }

    const metadata = loadPackageMetadata(cwd);
    const content = buildStarterContent(target.format, metadata, cwd);
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, `${content}\n`, 'utf-8');
    console.log(`Created ${target.path}`);
    console.log('Run npx agentdiff to score it.');
}

function formatScoreLine(label: string, score: number): string {
    const status = score >= 80 ? chalk.green('✓') : score >= 60 ? chalk.yellow('⚠') : chalk.red('✗');
    return `  ${label.padEnd(18)} ${String(score).padStart(3)}/100   ${status}`;
}

function collectIssues(result: AnalysisResult): Issue[] {
    return result.scores.flatMap((score) => score.issues);
}

function buildAntiPatternSummary(issues: Issue[]): Record<string, number> {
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
    const summary: Record<string, number> = Object.fromEntries(summaryOrder.map((id) => [id, 0]));

    for (const issue of issues) {
        summary[issue.antiPattern.id] = (summary[issue.antiPattern.id] ?? 0) + 1;
    }

    return summary;
}

function getWorstAntiPattern(summary: Record<string, number>): string | null {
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
    const severityRank: Record<'low' | 'medium' | 'high', number> = { low: 1, medium: 2, high: 3 };

    let worstId: string | null = null;
    let worstCount = 0;
    let worstSeverity = 0;

    for (const id of orderedIds) {
        const count = summary[id] ?? 0;
        if (count === 0) {
            continue;
        }

        const candidate = ANTI_PATTERNS[id];
        const severityScore = severityRank[candidate.severity];
        if (count > worstCount || (count === worstCount && severityScore > worstSeverity)) {
            worstCount = count;
            worstSeverity = severityScore;
            worstId = id;
        }
    }

    return worstId;
}

function groupIssuesByAntiPattern(issues: Issue[]): Issue[][] {
    const groups: Issue[][] = [];
    const byId = new Map<string, Issue[]>();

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

function formatIssueLine(issue: Issue): string {
    const lineLabel = issue.line > 0 ? `L${String(issue.line).padEnd(3)}` : '—   ';
    return `     ${lineLabel} ${issue.message}`;
}

function printReport(result: AnalysisResult, optimizedPath?: string, diffPath?: string, optimizedLines?: number): void {
    const issues = collectIssues(result);
    console.log(chalk.gray('─────────────────────────────────────────'));
    console.log(`  ${chalk.bold('agentdiff')}  ${chalk.gray('v0.1.0')}`);
    console.log(chalk.gray('─────────────────────────────────────────'));
    console.log('');
    console.log(`  Analyzing: ${path.basename(result.file.path)} (${result.file.lineCount} lines)`);
    console.log('');
    console.log(`  ${chalk.bold('SCORES')}`);
    console.log(`  ${chalk.gray('──────')}`);
    for (const score of result.scores) {
        console.log(formatScoreLine(score.dimension, score.score));
    }
    console.log('');
    console.log(`  Overall: ${result.overall}/100`);
    console.log('');
    console.log(`  ${chalk.bold('ISSUES FOUND')}`);
    console.log(`  ${chalk.gray('────────────')}`);

    if (issues.length === 0) {
        console.log('  None');
    } else {
        for (const group of groupIssuesByAntiPattern(issues)) {
            const antiPattern = group[0].antiPattern;
            const header = `${antiPattern.emoji} ${antiPattern.name.toUpperCase()}  (${group.length} issue${group.length === 1 ? '' : 's'})`;
            console.log(`  ${chalk.bold(header)}`);
            for (const issue of group) {
                console.log(formatIssueLine(issue));
            }
            console.log('');
        }

        console.log(`  ${chalk.bold('FIX HINTS')}`);
        console.log(`  ${chalk.gray('────────')}`);
        for (const group of groupIssuesByAntiPattern(issues)) {
            const antiPattern = ANTI_PATTERNS[group[0].antiPattern.id];
            console.log(`  ${antiPattern.emoji} ${antiPattern.name}: ${antiPattern.fix}`);
        }
    }

    if (optimizedPath || diffPath) {
        console.log('');
        console.log(`  ${chalk.bold('OPTIMIZATION')}`);
        console.log(`  ${chalk.gray('────────────')}`);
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
    console.log(chalk.gray('─────────────────────────────────────────'));
}

function toJson(result: AnalysisResult, optimizedPath?: string, diffPath?: string): string {
    const issues = collectIssues(result);
    const antiPatternSummary = buildAntiPatternSummary(issues);
    const worstAntiPattern = getWorstAntiPattern(antiPatternSummary);

    return JSON.stringify(
        {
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
        },
        null,
        2,
    );
}

function isLikelyErrorMessage(content: string): boolean {
    const trimmed = content.trim();
    return trimmed.length === 0 || trimmed.length < 40 || /^error[:\s]/i.test(trimmed) || trimmed.includes('ANTHROPIC_API_KEY');
}

function writeSyncOutputs(results: Map<string, string>): SyncResult[] {
    const synced: SyncResult[] = [];

    for (const config of agentConfigs) {
        const output = results.get(config.name);
        const destination = path.resolve(process.cwd(), config.filePaths[0]);

        if (typeof output !== 'string' || isLikelyErrorMessage(output)) {
            synced.push({
                agent: config.name,
                path: config.filePaths[0],
                lines: 0,
                status: 'error',
            });
            continue;
        }

        fs.mkdirSync(path.dirname(destination), { recursive: true });
        const normalized = output.replace(/\r\n/g, '\n').trimEnd();
        fs.writeFileSync(destination, `${normalized}\n`, 'utf-8');
        synced.push({
            agent: config.name,
            path: config.filePaths[0],
            lines: normalized.split('\n').length,
            status: 'written',
        });
    }

    return synced;
}

function printSyncSummary(synced: SyncResult[]): void {
    console.log(chalk.gray('─────────────────────────────────────────'));
    console.log(`  ${chalk.bold('agentdiff --sync results')}`);
    console.log(chalk.gray('─────────────────────────────────────────'));

    for (const item of synced) {
        const status = item.status === 'written' ? chalk.green('✓') : chalk.red('✗');
        console.log(`  ${status}  ${item.path.padEnd(30)} (${String(item.lines)} lines)`);
    }

    const writtenCount = synced.filter((item) => item.status === 'written').length;
    const failedCount = synced.length - writtenCount;
    console.log(chalk.gray('─────────────────────────────────────────'));
    if (failedCount === 0) {
        console.log(`  ${writtenCount} files written. All agents synced.`);
    } else {
        console.log(`  ${writtenCount} files written. ${failedCount} syncs failed.`);
    }
}

async function main(): Promise<void> {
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

    const options = program.opts<{ file?: string; init: boolean; optimize: boolean; write: boolean; json: boolean; sync: boolean }>();

    if (options.init) {
        runInit(process.cwd());
        return;
    }

    const filePath = options.file ?? detectContextFile();
    const parsed = parseContextFile(filePath);

    if (options.sync) {
        const apiKey = process.env.ANTHROPIC_API_KEY;
        if (!apiKey) {
            console.error('ANTHROPIC_API_KEY not set. Run with --no-optimize to skip AI optimization, or set the key.');
            process.exit(1);
        }

        const optimizedMap = await optimizeForAll(parsed.content, apiKey);
        const synced = writeSyncOutputs(optimizedMap);

        if (options.json) {
            console.log(JSON.stringify({ synced }, null, 2));
            return;
        }

        printSyncSummary(synced);
        return;
    }

    const scores = scoreFile(parsed);
    const overall = Math.round(scores.reduce((sum, score) => sum + score.score, 0) / scores.length);
    const result: AnalysisResult = { file: parsed, scores, overall };

    let optimized: string | undefined;
    let optimizedPath: string | undefined;
    let diffPath: string | undefined;

    if (options.optimize) {
        const apiKey = process.env.ANTHROPIC_API_KEY;
        if (!apiKey) {
            console.error('ANTHROPIC_API_KEY not set. Run with --no-optimize to skip AI optimization, or set the key.');
            process.exit(1);
        }

        const sourceConfig = getAgentConfigByName(parsed.agent);
        if (!sourceConfig) {
            console.error(`Unsupported context file: ${parsed.path}`);
            process.exit(1);
        }

        optimized = await optimizeContextFile(parsed.content, parsed.agent, sourceConfig, apiKey);
        if (optimized) {
            result.optimized = optimized;
            optimizedPath = path.join(path.dirname(parsed.path), 'AGENTS.md.optimized');
            if (options.write) {
                fs.writeFileSync(optimizedPath, `${optimized}\n`, 'utf-8');
            }
            diffPath = options.json ? writeDiff(parsed, optimized, false) : writeAndPrintDiff(parsed, optimized);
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
