export interface ParsedFile {
    path: string;
    content: string;
    lines: string[];
    lineCount: number;
    agent: string;
}

export interface AgentConfig {
    name: string;
    filePaths: string[];
    tokenLimit: number;
    lineLimit: number;
    supportsMarkdown: boolean;
    notes: string;
}

export interface AntiPattern {
    id: string;
    name: string;
    emoji: string;
    severity: 'low' | 'medium' | 'high';
}

export interface Issue {
    line: number;
    type: string;
    message: string;
    antiPattern: AntiPattern;
}

export interface ScoreResult {
    dimension: string;
    score: number;
    issues: Issue[];
}

export interface AnalysisResult {
    file: ParsedFile;
    scores: ScoreResult[];
    overall: number;
    optimized?: string;
}

export interface SyncResult {
    agent: string;
    path: string;
    lines: number;
    status: string;
}
