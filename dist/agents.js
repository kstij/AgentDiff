"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.contextFilePriorityOrder = exports.agentConfigs = void 0;
exports.detectAgent = detectAgent;
exports.getAgentConfigByName = getAgentConfigByName;
exports.getAgentConfigForPath = getAgentConfigForPath;
exports.getPrimaryAgentPath = getPrimaryAgentPath;
exports.resolveOutputPath = resolveOutputPath;
const node_path_1 = __importDefault(require("node:path"));
exports.agentConfigs = [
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
exports.contextFilePriorityOrder = [
    'CLAUDE.md',
    'AGENTS.md',
    '.cursorrules',
    'cursor.rules',
    '.windsurfrules',
    '.github/copilot-instructions.md',
    'CONVENTIONS.md',
    '.clinerules',
];
function normalizeForMatch(filePath) {
    return filePath.replace(/\\/g, '/').toLowerCase();
}
function matchesConfiguredPath(filePath, configuredPath) {
    const normalizedFilePath = normalizeForMatch(filePath);
    const normalizedConfiguredPath = normalizeForMatch(configuredPath);
    return normalizedFilePath.endsWith(normalizedConfiguredPath);
}
function detectAgent(filePath) {
    for (const config of exports.agentConfigs) {
        if (config.filePaths.some((configuredPath) => matchesConfiguredPath(filePath, configuredPath))) {
            return config.name;
        }
    }
    return 'Unknown';
}
function getAgentConfigByName(agentName) {
    return exports.agentConfigs.find((config) => config.name === agentName);
}
function getAgentConfigForPath(filePath) {
    const agentName = detectAgent(filePath);
    return getAgentConfigByName(agentName);
}
function getPrimaryAgentPath(agentName) {
    return getAgentConfigByName(agentName)?.filePaths[0];
}
function resolveOutputPath(baseDir, relativePath) {
    return node_path_1.default.resolve(baseDir, relativePath);
}
//# sourceMappingURL=agents.js.map