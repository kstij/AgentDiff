import { ParsedFile, ScoreResult } from './types';
export declare function scoreLength(file: ParsedFile): ScoreResult;
export declare function scoreContradiction(file: ParsedFile): ScoreResult;
export declare function scoreStaleness(file: ParsedFile): ScoreResult;
export declare function scoreSpecificity(file: ParsedFile): ScoreResult;
export declare function scoreRedundancy(file: ParsedFile): ScoreResult;
export declare function scoreFile(file: ParsedFile): ScoreResult[];
