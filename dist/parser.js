"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseContextFile = parseContextFile;
exports.detectContextFile = detectContextFile;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const agents_1 = require("./agents");
function readFileOrExit(filePath) {
    if (!node_fs_1.default.existsSync(filePath)) {
        console.error(`No context file found at ${filePath}`);
        process.exit(1);
    }
    return node_fs_1.default.readFileSync(filePath, 'utf-8');
}
function parseContextFile(filePath) {
    const resolvedPath = node_path_1.default.resolve(filePath);
    const content = readFileOrExit(resolvedPath);
    const normalized = content.replace(/\r\n/g, '\n');
    const lines = normalized.split('\n');
    return {
        path: resolvedPath,
        content: normalized,
        lines,
        lineCount: lines.length,
        agent: (0, agents_1.detectAgent)(resolvedPath),
    };
}
function detectContextFile(cwd = process.cwd()) {
    for (const candidate of agents_1.contextFilePriorityOrder) {
        const resolved = node_path_1.default.resolve(cwd, candidate);
        if (node_fs_1.default.existsSync(resolved)) {
            return resolved;
        }
    }
    console.error('No supported agent context file found in the current directory');
    process.exit(1);
}
//# sourceMappingURL=parser.js.map