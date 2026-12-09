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
export type RunnerEvent =
  | { type: "log"; level: ConsoleLevel; text: string }
  | { type: "error"; text: string }
  | { type: "test"; name: string; passed: boolean; detail: string }
  | { type: "done"; status: RunStatus };
