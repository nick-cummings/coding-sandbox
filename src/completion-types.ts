import type { Language } from "./exercises";

export interface CompletionRequest {
  id: number;
  source: string;
  language: Language;
  position: number;
}

export interface ScriptCompletion {
  label: string;
  type: string;
  apply?: string;
}

export interface ScriptCompletions {
  from: number;
  to: number;
  options: ScriptCompletion[];
}

export interface CompletionResponse {
  id: number;
  result: ScriptCompletions | null;
}
