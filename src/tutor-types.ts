import type { Language } from "./exercises.js";
import type { RunStatus } from "./runner-types.js";

export interface TutorMessage {
  role: "user" | "assistant";
  text: string;
}

/** A source snapshot taken when a user submitted an earlier tutor question. */
export interface TutorRevision {
  question: string;
  source: string;
}

export interface TutorRunSnapshot {
  exerciseId: string;
  language: Language;
  source: string;
  mode: "run" | "tests";
  status: RunStatus | "running";
  output: string;
  passed: number;
  total: number;
}

export interface TutorContext {
  exerciseId: string;
  exerciseTitle: string;
  language: Language;
  source: string;
  latestRun: TutorRunSnapshot | null;
}

export interface TutorRequest {
  exerciseId: string;
  language: Language;
  source: string;
  latestRun: TutorRunSnapshot | null;
  messages: TutorMessage[];
  /** Optional for compatibility with existing browser clients. */
  revisions?: TutorRevision[];
}

export interface TutorCitation {
  url: string;
  title: string;
  startIndex: number;
  endIndex: number;
}

/** Each event is encoded as one JSON SSE `data:` event. */
export type TutorStreamEvent =
  | { type: "delta"; text: string }
  | { type: "status"; text: string }
  | { type: "done"; text: string; citations: TutorCitation[] }
  | { type: "error"; message: string; retryable: boolean };

export const TUTOR_LIMITS = {
  sourceChars: 24_000,
  runOutputChars: 12_000,
  messageChars: 8_000,
  historyMessages: 20,
  historyChars: 32_000,
  revisionMessages: 3,
  storedRevisions: 4,
  revisionQuestionChars: 500,
  requestBytes: 210_000,
  responseChars: 24_000,
  timeoutMs: 90_000,
} as const;
