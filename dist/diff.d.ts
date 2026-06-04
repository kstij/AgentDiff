import { ParsedFile } from './types';
export declare function writeAndPrintDiff(original: ParsedFile, optimized: string): string;
export declare function writeDiff(original: ParsedFile, optimized: string, printToTerminal: boolean): string;
