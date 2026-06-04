import path from 'node:path';
import { AgentConfig } from './types';

export const agentConfigs: AgentConfig[] = [
    {
        name: 'Claude Code',
        filePaths: ['CLAUDE.md'],
        tokenLimit: 2000,
        lineLimit: 100,
        supportsMarkdown: true,
        notes: 'Most flexible. Supports headers, lists, code blocks.',
    },
    {
        name: 'Cursor',
        filePaths: ['.cursorrules', 'cursor.rules'],
        tokenLimit: 2000,
        lineLimit: 80,
        supportsMarkdown: false,
        notes: 'Penalizes heavy markdown. Plain text rules work best. ~500 word sweet spot.',
    },
    {
        name: 'Windsurf',
        filePaths: ['.windsurfrules'],
        tokenLimit: 6000,
        lineLimit: 200,
        supportsMarkdown: true,
        notes: 'Cascade reads entire file. More tolerant of length than Cursor.',
    },
    {
        name: 'GitHub Copilot',
        filePaths: ['.github/copilot-instructions.md'],
        tokenLimit: 8000,
        lineLimit: 300,
        supportsMarkdown: true,
        notes: 'Penalizes deeply nested headers. Flat structure recommended.',
    },
    {
        name: 'Devin / OpenHands',
        filePaths: ['AGENTS.md'],
        tokenLimit: 2000,
        lineLimit: 100,
        supportsMarkdown: true,
        notes: 'Cross-agent standard. Keep concise, real examples over prose rules.',
    },
    {
        name: 'Aider',
        filePaths: ['CONVENTIONS.md'],
        tokenLimit: 1500,
        lineLimit: 60,
        supportsMarkdown: true,
        notes: 'Loaded on every request. Shorter = cheaper. Code examples strongly preferred.',
    },
    {
        name: 'Cline',
        filePaths: ['.clinerules'],
        tokenLimit: 4000,
        lineLimit: 150,
        supportsMarkdown: false,
        notes: 'Plain text or minimal markdown. Loaded into system prompt on every task.',
    },
];

export const contextFilePriorityOrder = [
    'CLAUDE.md',
    'AGENTS.md',
    '.cursorrules',
    'cursor.rules',
    '.windsurfrules',
    '.github/copilot-instructions.md',
    'CONVENTIONS.md',
    '.clinerules',
];

function normalizeForMatch(filePath: string): string {
    return filePath.replace(/\\/g, '/').toLowerCase();
}

function matchesConfiguredPath(filePath: string, configuredPath: string): boolean {
    const normalizedFilePath = normalizeForMatch(filePath);
    const normalizedConfiguredPath = normalizeForMatch(configuredPath);
    return normalizedFilePath.endsWith(normalizedConfiguredPath);
}

export function detectAgent(filePath: string): string {
    for (const config of agentConfigs) {
        if (config.filePaths.some((configuredPath) => matchesConfiguredPath(filePath, configuredPath))) {
            return config.name;
        }
    }

    return 'Unknown';
}

export function getAgentConfigByName(agentName: string): AgentConfig | undefined {
    return agentConfigs.find((config) => config.name === agentName);
}

export function getAgentConfigForPath(filePath: string): AgentConfig | undefined {
    const agentName = detectAgent(filePath);
    return getAgentConfigByName(agentName);
}

export function getPrimaryAgentPath(agentName: string): string | undefined {
    return getAgentConfigByName(agentName)?.filePaths[0];
}

export function resolveOutputPath(baseDir: string, relativePath: string): string {
    return path.resolve(baseDir, relativePath);
}
