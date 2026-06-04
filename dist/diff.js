"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.writeAndPrintDiff = writeAndPrintDiff;
exports.writeDiff = writeDiff;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const chalk_1 = __importDefault(require("chalk"));
const { createPatch } = require('diff');
function colorizeDiffLine(line) {
    if (line.startsWith('+++') || line.startsWith('---')) {
        return line;
    }
    if (line.startsWith('@@')) {
        return chalk_1.default.cyan(line);
    }
    if (line.startsWith('+')) {
        return chalk_1.default.green(line);
    }
    if (line.startsWith('-')) {
        return chalk_1.default.red(line);
    }
    return line;
}
function writeAndPrintDiff(original, optimized) {
    return writeDiff(original, optimized, true);
}
function writeDiff(original, optimized, printToTerminal) {
    const patch = createPatch(node_path_1.default.basename(original.path), original.content, optimized);
    const diffPath = `${node_path_1.default.basename(original.path)}.diff`;
    node_fs_1.default.writeFileSync(diffPath, patch, 'utf-8');
    if (printToTerminal) {
        for (const line of patch.split('\n')) {
            console.log(colorizeDiffLine(line));
        }
    }
    return diffPath;
}
//# sourceMappingURL=diff.js.map