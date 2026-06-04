import { AgentConfig } from './types';
export declare const agentConfigs: AgentConfig[];
export declare const contextFilePriorityOrder: string[];
export declare function detectAgent(filePath: string): string;
export declare function getAgentConfigByName(agentName: string): AgentConfig | undefined;
export declare function getAgentConfigForPath(filePath: string): AgentConfig | undefined;
export declare function getPrimaryAgentPath(agentName: string): string | undefined;
export declare function resolveOutputPath(baseDir: string, relativePath: string): string;
