"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.scoreLength = scoreLength;
exports.scoreContradiction = scoreContradiction;
exports.scoreStaleness = scoreStaleness;
exports.scoreSpecificity = scoreSpecificity;
exports.scoreRedundancy = scoreRedundancy;
exports.scoreFile = scoreFile;
const antiPatterns_1 = require("./lib/antiPatterns");
const agents_1 = require("./agents");
function clampScore(score) {
    return Math.max(0, Math.min(100, Math.round(score)));
}
function issueAntiPattern(id) {
    const antiPattern = antiPatterns_1.ANTI_PATTERNS[id];
    return {
        id: antiPattern.id,
        name: antiPattern.name,
        emoji: antiPattern.emoji,
        severity: antiPattern.severity,
    };
}
function getAntiPattern(issueType, context) {
    if (issueType === 'staleness') {
        return /src\/|\.ts|\.js|\.py|\.tsx|\.jsx/i.test(context) ? issueAntiPattern('ghost-path') : issueAntiPattern('stale-snapshot');
    }
    if (issueType === 'redundancy') {
        return issueAntiPattern('obvious-oracle');
    }
    if (issueType === 'contradiction') {
        return issueAntiPattern('contradiction-trap');
    }
    if (issueType === 'length') {
        const lineCount = Number.parseInt(context, 10);
        return lineCount > 200 ? issueAntiPattern('wall-of-text') : issueAntiPattern('rule-hoarder');
    }
    if (issueType === 'format') {
        return issueAntiPattern('format-mismatch');
    }
    if (issueType === 'vague' || issueType === 'vagueness') {
        return issueAntiPattern('obvious-oracle');
    }
    return issueAntiPattern('obvious-oracle');
}
function addIssue(issues, line, type, message, context) {
    issues.push({ line, type, message, antiPattern: getAntiPattern(type, context) });
}
function scoreLength(file) {
    const lineCount = file.lineCount;
    let score = 100;
    const issues = [];
    if (lineCount <= 50) {
        score = 100;
    }
    else if (lineCount <= 100) {
        score = 80;
    }
    else if (lineCount <= 150) {
        score = 60;
        addIssue(issues, 0, 'length', `${lineCount} lines. Consider cutting repetitive rules.`, String(lineCount));
    }
    else if (lineCount <= 200) {
        score = 40;
        addIssue(issues, 0, 'length', `${lineCount} lines. Rule hoarding makes agent guidance harder to follow.`, String(lineCount));
    }
    else {
        score = 20;
        addIssue(issues, 0, 'length', `${lineCount} lines. Agent ignores the middle 40%.`, String(lineCount));
    }
    return {
        dimension: 'Length',
        score,
        issues,
    };
}
function normalizeRuleTail(text) {
    return text
        .toLowerCase()
        .replace(/["'`]/g, '')
        .replace(/\b(the|a|an|to|for|of|and|or|in|on|with|by|be|is|are|do|does|don't|do not|not)\b/g, ' ')
        .replace(/[^a-z0-9\s/-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}
function stripOptionalLeadVerb(text) {
    return text.replace(/^(?:use|to)\s+/, '');
}
function extractDirective(line) {
    const patterns = [
        { kind: 'always', regex: /^\s*[-*\d.]*\s*always(?:\s+use)?\s+(.+)$/i },
        { kind: 'never', regex: /^\s*[-*\d.]*\s*never(?:\s+use)?\s+(.+)$/i },
        { kind: 'use', regex: /^\s*[-*\d.]*\s*use\s+(.+)$/i },
        { kind: "don't use", regex: /^\s*[-*\d.]*\s*(?:don't use|do not use)\s+(.+)$/i },
        { kind: 'prefer', regex: /^\s*[-*\d.]*\s*prefer\s+(.+)$/i },
        { kind: 'avoid', regex: /^\s*[-*\d.]*\s*avoid\s+(.+)$/i },
    ];
    for (const pattern of patterns) {
        const match = line.match(pattern.regex);
        if (match) {
            return { kind: pattern.kind, target: normalizeRuleTail(stripOptionalLeadVerb(match[1])) };
        }
    }
    return null;
}
function scoreContradiction(file) {
    const issues = [];
    const directives = [];
    file.lines.forEach((line, index) => {
        const directive = extractDirective(line);
        if (directive && directive.target) {
            directives.push({ line: index + 1, kind: directive.kind, target: directive.target, text: line.trim() });
        }
    });
    const conflictingPairs = new Set();
    for (let i = 0; i < directives.length; i += 1) {
        for (let j = i + 1; j < directives.length; j += 1) {
            const first = directives[i];
            const second = directives[j];
            const sameTarget = first.target === second.target && first.target.length > 0;
            if (!sameTarget) {
                continue;
            }
            const pairKinds = [first.kind, second.kind].sort().join('|');
            const contradiction = pairKinds === 'always|never' ||
                pairKinds === 'never|use' ||
                pairKinds === "don't use|use" ||
                pairKinds === 'avoid|prefer';
            if (contradiction) {
                const key = `${first.line}-${second.line}-${first.target}-${pairKinds}`;
                if (!conflictingPairs.has(key)) {
                    conflictingPairs.add(key);
                    addIssue(issues, first.line, 'contradiction', `Conflicts with line ${second.line}: ${second.text}`, `${first.text} ${second.text}`);
                    addIssue(issues, second.line, 'contradiction', `Conflicts with line ${first.line}: ${first.text}`, `${first.text} ${second.text}`);
                }
            }
        }
    }
    const conflictCount = conflictingPairs.size;
    const score = clampScore(100 - conflictCount * 25);
    return {
        dimension: 'Contradictions',
        score,
        issues,
    };
}
const stalePatterns = [
    {
        type: 'staleness',
        regex: /(^|\s)([A-Za-z0-9._-]+\/[A-Za-z0-9._/-]+\.[A-Za-z0-9]+)(\s|$)/,
        message: (match) => `Hardcoded path "${match[2]}" — likely stale`,
    },
    {
        type: 'staleness',
        regex: /\b(React|Node|TypeScript|Next\.js|Vue|Angular|Svelte)\s+\d+(?:\.\d+)?\b/i,
        message: (match) => `Version pinned to "${match[0].trim()}" — remove or make generic`,
    },
    {
        type: 'staleness',
        regex: /\b[a-z0-9@._/-]+@\d+\.\d+\.\d+(?:[-+][a-z0-9.-]+)?\b/i,
        message: (match) => `Dependency version reference "${match[0].trim()}" — likely stale`,
    },
    {
        type: 'staleness',
        regex: /\b(current sprint|this week|today|tomorrow|next week|\d{4}-\d{2}-\d{2})\b/i,
        message: (match) => `Temporal reference "${match[0].trim()}" — likely stale`,
    },
];
function scoreStaleness(file) {
    const issues = [];
    const seen = new Set();
    file.lines.forEach((line, index) => {
        for (const pattern of stalePatterns) {
            const match = line.match(pattern.regex);
            if (match) {
                const key = `${index + 1}:${pattern.type}:${match[0]}`;
                if (!seen.has(key)) {
                    seen.add(key);
                    addIssue(issues, index + 1, pattern.type, pattern.message(match), match[0]);
                }
            }
        }
    });
    const score = clampScore(100 - issues.length * 20);
    return {
        dimension: 'Staleness',
        score,
        issues,
    };
}
const vaguePatterns = [
    /\bwrite clean code\b/i,
    /\bfollow best practices\b/i,
    /\bbe careful\b/i,
    /\bmake sure to\b/i,
    /\balways be\b/i,
    /\bensure quality\b/i,
];
const specificPatterns = [
    /`[^`]+`/,
    /\b(?:npm|pnpm|bun|yarn)\s+run\s+[a-z0-9:-]+\b/i,
    /\b(?:npm|pnpm|bun|yarn)\s+[a-z0-9:-]+\b/i,
    /\b[A-Za-z0-9._/-]+\.[A-Za-z0-9]+\b/,
    /\b(?:src|lib|app|test|tests|spec)\/[A-Za-z0-9._/-]+\b/,
];
function scoreSpecificity(file) {
    const issues = [];
    let score = 60;
    file.lines.forEach((line, index) => {
        for (const pattern of vaguePatterns) {
            if (pattern.test(line)) {
                addIssue(issues, index + 1, 'vagueness', `Vague rule: ${line.trim()}`, line);
                score -= 15;
                break;
            }
        }
        for (const pattern of specificPatterns) {
            if (pattern.test(line)) {
                score += 10;
                break;
            }
        }
    });
    return {
        dimension: 'Specificity',
        score: clampScore(score),
        issues,
    };
}
const redundantPatterns = [
    { regex: /\bwrite comments? in your code\b/i, message: '"write comments in your code" — LLM default, remove' },
    { regex: /\buse meaningful variable names\b/i, message: '"use meaningful variable names" — LLM default, remove' },
    { regex: /\bdon't break existing tests\b/i, message: '"don\'t break existing tests" — LLM default, remove' },
    { regex: /\bfollow the existing code style\b/i, message: '"follow the existing code style" — LLM default, remove' },
    { regex: /\bdon't introduce bugs\b/i, message: '"don\'t introduce bugs" — LLM default, remove' },
];
function scoreRedundancy(file) {
    const issues = [];
    file.lines.forEach((line, index) => {
        for (const pattern of redundantPatterns) {
            if (pattern.regex.test(line)) {
                addIssue(issues, index + 1, 'redundancy', pattern.message, line);
                break;
            }
        }
    });
    const score = clampScore(100 - issues.length * 20);
    return {
        dimension: 'Redundancy',
        score,
        issues,
    };
}
function estimateTokens(file) {
    return Math.ceil(file.content.length / 4);
}
function countCodeBlockLines(lines, startIndex) {
    let index = startIndex + 1;
    let lineCount = 0;
    while (index < lines.length) {
        if (lines[index].trim().startsWith('```')) {
            return { endIndex: index, lineCount };
        }
        lineCount += 1;
        index += 1;
    }
    return { endIndex: lines.length - 1, lineCount };
}
function countSentences(text) {
    const matches = text.match(/[^.!?]+[.!?]+/g);
    return matches ? matches.length : 0;
}
function scoreFormatCompliance(file) {
    const config = (0, agents_1.getAgentConfigByName)(file.agent);
    const issues = [];
    let score = 100;
    if (config) {
        if (file.lineCount > config.lineLimit) {
            score -= 30;
            addIssue(issues, 1, 'format', `Line count ${file.lineCount} exceeds recommended ${config.lineLimit} for ${config.name}`, String(file.lineCount));
        }
        const estimatedTokens = estimateTokens(file);
        if (estimatedTokens > config.tokenLimit) {
            score -= 30;
            addIssue(issues, 1, 'format', `Estimated token count ${estimatedTokens} exceeds recommended ${config.tokenLimit} for ${config.name}`, String(estimatedTokens));
        }
        if (config.name === 'Cursor') {
            file.lines.forEach((line, index) => {
                if (/^#{1,3}\s+/.test(line)) {
                    score -= 20;
                    addIssue(issues, index + 1, 'format', 'Markdown headers are treated literally in Cursor rules', line);
                }
                if (/<\/?[a-z][^>]*>/i.test(line)) {
                    score -= 20;
                    addIssue(issues, index + 1, 'format', 'HTML tags are passed literally in Cursor rules', line);
                }
            });
        }
        if (config.name === 'GitHub Copilot') {
            let inCodeBlock = false;
            let codeBlockStart = 0;
            let codeBlockLines = 0;
            file.lines.forEach((line, index) => {
                if (line.trim().startsWith('```')) {
                    if (!inCodeBlock) {
                        inCodeBlock = true;
                        codeBlockStart = index + 1;
                        codeBlockLines = 0;
                    }
                    else {
                        if (codeBlockLines > 20) {
                            score -= 15;
                            addIssue(issues, codeBlockStart, 'format', `Code block longer than 20 lines (${codeBlockLines})`, String(codeBlockLines));
                        }
                        inCodeBlock = false;
                    }
                    return;
                }
                if (inCodeBlock) {
                    codeBlockLines += 1;
                }
                if (/^####\s+/.test(line)) {
                    score -= 25;
                    addIssue(issues, index + 1, 'format', 'Headers deeper than H3 are discouraged in Copilot instructions', line);
                }
            });
        }
        if (config.name === 'Aider') {
            const hasCodeBlock = file.lines.some((line) => line.trim().startsWith('```'));
            if (!hasCodeBlock) {
                score -= 20;
                addIssue(issues, 1, 'format', 'Aider learns best from concrete code examples, not prose rules', file.content);
            }
            let inCodeBlock = false;
            let paragraphLines = [];
            let paragraphStart = 1;
            const flushParagraph = () => {
                const paragraph = paragraphLines.join(' ').trim();
                if (paragraph && !inCodeBlock && countSentences(paragraph) > 3) {
                    score -= 10;
                    addIssue(issues, paragraphStart, 'format', 'Prose paragraph exceeds 3 sentences', paragraph);
                }
                paragraphLines = [];
            };
            file.lines.forEach((line, index) => {
                const trimmed = line.trim();
                if (trimmed.startsWith('```')) {
                    flushParagraph();
                    inCodeBlock = !inCodeBlock;
                    paragraphStart = index + 2;
                    return;
                }
                if (!inCodeBlock && trimmed === '') {
                    flushParagraph();
                    paragraphStart = index + 2;
                    return;
                }
                if (!inCodeBlock) {
                    if (paragraphLines.length === 0) {
                        paragraphStart = index + 1;
                    }
                    paragraphLines.push(trimmed);
                }
            });
            flushParagraph();
        }
        if (config.name === 'Cline') {
            file.lines.forEach((line, index) => {
                if (/^#{1,6}\s+/.test(line)) {
                    score -= 15;
                    addIssue(issues, index + 1, 'format', 'Cline loads raw prompt text; markdown headers are unnecessary', line);
                }
            });
        }
    }
    return {
        dimension: 'Format Compliance',
        score: clampScore(score),
        issues,
    };
}
function scoreFile(file) {
    return [
        scoreLength(file),
        scoreContradiction(file),
        scoreStaleness(file),
        scoreSpecificity(file),
        scoreRedundancy(file),
        scoreFormatCompliance(file),
    ];
}
//# sourceMappingURL=scorer.js.map