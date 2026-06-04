"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.optimizeContextFile = optimizeContextFile;
exports.optimizeForAll = optimizeForAll;
exports.buildSystemPrompt = buildSystemPrompt;
const sdk_1 = __importDefault(require("@anthropic-ai/sdk"));
const agents_1 = require("./agents");
function buildSystemPrompt(agentName, config) {
    return `You are an expert at writing minimal, effective context files for AI coding agents.
You are optimizing specifically for: ${agentName}

Agent constraints:
- Recommended max tokens: ${config.tokenLimit}
- Recommended max lines: ${config.lineLimit}
- Supports markdown: ${config.supportsMarkdown}
- Key constraint: ${config.notes}

Rules for a good context file for ${agentName}:
- Stay under ${config.lineLimit} lines
${config.supportsMarkdown ? '- Use markdown headers sparingly - only for major sections' : '- NO markdown headers or HTML - plain text rules only'}
- No hardcoded file paths or pinned version numbers
- No rules an LLM already knows (clean code, meaningful names, etc.)
- No contradictions
- Every rule must be specific and actionable
- Include: tech stack (brief), test command, lint command, key conventions only
- Do NOT include: architecture diagrams, full directory trees, obvious defaults

Return ONLY the optimized file content. No preamble, no explanation, no code fences.`;
}
async function callAnthropic(content, agentName, config, apiKey) {
    const client = new sdk_1.default({ apiKey });
    const response = await client.messages.create({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 2000,
        system: buildSystemPrompt(agentName, config),
        messages: [
            {
                role: 'user',
                content: `Optimize this context file:\n\n${content}`,
            },
        ],
    });
    const textParts = response.content
        .filter((part) => part.type === 'text' && typeof part.text === 'string')
        .map((part) => part.text);
    return textParts.join('').trim();
}
async function optimizeContextFile(fileContent, agentName, config, apiKey) {
    if (!apiKey) {
        throw new Error('ANTHROPIC_API_KEY not set. Run with --no-optimize to skip AI optimization, or set the key.');
    }
    try {
        return await callAnthropic(fileContent, agentName, config, apiKey);
    }
    catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(message);
        return undefined;
    }
}
async function optimizeForAll(content, apiKey) {
    if (!apiKey) {
        throw new Error('ANTHROPIC_API_KEY not set. Run with --no-optimize to skip AI optimization, or set the key.');
    }
    const results = new Map();
    for (const config of agents_1.agentConfigs) {
        try {
            const optimized = await callAnthropic(content, config.name, config, apiKey);
            results.set(config.name, optimized);
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            results.set(config.name, message);
        }
    }
    return results;
}
//# sourceMappingURL=optimizer.js.map