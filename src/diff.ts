import fs from 'node:fs';
import path from 'node:path';
import chalk from 'chalk';
import { ParsedFile } from './types';

const { createPatch } = require('diff') as {
    createPatch(fileName: string, oldStr: string, newStr: string): string;
};

function colorizeDiffLine(line: string): string {
    if (line.startsWith('+++') || line.startsWith('---')) {
        return line;
    }

    if (line.startsWith('@@')) {
        return chalk.cyan(line);
    }

    if (line.startsWith('+')) {
        return chalk.green(line);
    }

    if (line.startsWith('-')) {
        return chalk.red(line);
    }

    return line;
}

export function writeAndPrintDiff(original: ParsedFile, optimized: string): string {
    return writeDiff(original, optimized, true);
}

export function writeDiff(original: ParsedFile, optimized: string, printToTerminal: boolean): string {
    const patch = createPatch(path.basename(original.path), original.content, optimized);
    const diffPath = `${path.basename(original.path)}.diff`;
    fs.writeFileSync(diffPath, patch, 'utf-8');

    if (printToTerminal) {
        for (const line of patch.split('\n')) {
            console.log(colorizeDiffLine(line));
        }
    }

    return diffPath;
}
