import fs from 'node:fs';
import path from 'node:path';
import { contextFilePriorityOrder, detectAgent } from './agents';
import { ParsedFile } from './types';

function readFileOrExit(filePath: string): string {
    if (!fs.existsSync(filePath)) {
        console.error(`No context file found at ${filePath}`);
        process.exit(1);
    }

    return fs.readFileSync(filePath, 'utf-8');
}

export function parseContextFile(filePath: string): ParsedFile {
    const resolvedPath = path.resolve(filePath);
    const content = readFileOrExit(resolvedPath);
    const normalized = content.replace(/\r\n/g, '\n');
    const lines = normalized.split('\n');

    return {
        path: resolvedPath,
        content: normalized,
        lines,
        lineCount: lines.length,
        agent: detectAgent(resolvedPath),
    };
}

export function detectContextFile(cwd: string = process.cwd()): string {
    for (const candidate of contextFilePriorityOrder) {
        const resolved = path.resolve(cwd, candidate);
        if (fs.existsSync(resolved)) {
            return resolved;
        }
    }

    console.error('No supported agent context file found in the current directory');
    process.exit(1);
}
