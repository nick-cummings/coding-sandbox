export interface RunnerTest {
  name: string;
  expression: string;
  expected: unknown;
}
export interface RunRequest {
  source: string;
  language: "ts" | "js";
  tests?: readonly RunnerTest[];
}
export type RunStatus = "completed" | "stopped" | "timeout" | "error";
export type ConsoleLevel = "log" | "warn" | "error" | "info";
export interface ConsoleEntry {
  type: "log";
  level: ConsoleLevel;
  text: string;
  expandedText?: string;
  truncated?: true;
}
export type RunnerEvent =
  | ConsoleEntry
  | { type: "error"; text: string }
  | { type: "test"; name: string; passed: boolean; detail: string }
  | { type: "done"; status: RunStatus };
