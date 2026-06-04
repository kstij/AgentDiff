import { AgentConfig } from './types';
declare function buildSystemPrompt(agentName: string, config: AgentConfig): string;
export declare function optimizeContextFile(fileContent: string, agentName: string, config: AgentConfig, apiKey: string): Promise<string | undefined>;
export declare function optimizeForAll(content: string, apiKey: string): Promise<Map<string, string>>;
export { buildSystemPrompt };
