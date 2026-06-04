"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ANTI_PATTERNS = void 0;
exports.ANTI_PATTERNS = {
    'ghost-path': {
        id: 'ghost-path',
        name: 'Ghost Path',
        emoji: '👻',
        severity: 'high',
        description: 'Hardcoded file paths that are probably stale',
        fix: 'Remove specific file paths. Describe structure in prose instead.',
    },
    'obvious-oracle': {
        id: 'obvious-oracle',
        name: 'Obvious Oracle',
        emoji: '🔮',
        severity: 'medium',
        description: 'Rules the LLM already knows by default',
        fix: 'Delete these. Every LLM knows to write clean code.',
    },
    'contradiction-trap': {
        id: 'contradiction-trap',
        name: 'Contradiction Trap',
        emoji: '⚡',
        severity: 'high',
        description: 'Two rules that directly conflict with each other',
        fix: 'Keep the more specific rule. Delete the general one.',
    },
    'readme-dump': {
        id: 'readme-dump',
        name: 'Readme Dump',
        emoji: '📚',
        severity: 'high',
        description: 'Entire README or docs pasted as context',
        fix: 'Extract only conventions and commands. Cut everything descriptive.',
    },
    'rule-hoarder': {
        id: 'rule-hoarder',
        name: 'Rule Hoarder',
        emoji: '🗄️',
        severity: 'medium',
        description: 'Every past mistake became a rule, none ever removed',
        fix: 'Audit each rule. If it has not saved you in 30 days, cut it.',
    },
    'stale-snapshot': {
        id: 'stale-snapshot',
        name: 'Stale Snapshot',
        emoji: '📸',
        severity: 'medium',
        description: 'Pinned versions, sprint references, outdated dates',
        fix: 'Remove version pins. Reference docs instead of inlining versions.',
    },
    'wall-of-text': {
        id: 'wall-of-text',
        name: 'Wall of Text',
        emoji: '🧱',
        severity: 'high',
        description: '200+ lines - agent starts ignoring the middle',
        fix: 'Cut to under 80 lines. If everything is important, nothing is.',
    },
    'format-mismatch': {
        id: 'format-mismatch',
        name: 'Format Mismatch',
        emoji: '🔧',
        severity: 'medium',
        description: 'Using markdown in a file that does not support it',
        fix: 'Convert to plain text rules. Remove all # headers and bold markup.',
    },
};
//# sourceMappingURL=antiPatterns.js.map