import type { Language } from "./exercises";
import type { RunnerEvent } from "./runner-types";
import { TUTOR_LIMITS, type TutorRunSnapshot } from "./tutor-types";

export function tutorThreadKey(exerciseId: string, language: Language): string {
  return exerciseId + ":" + language;
}

export function createRunSnapshot(
  exerciseId: string,
  language: Language,
  source: string,
  checkTests: boolean,
  testCount: number,
): TutorRunSnapshot {
  return {
    exerciseId,
    language,
    source,
    mode: checkTests ? "tests" : "run",
    status: "running",
    output: "",
    passed: 0,
    total: checkTests ? testCount : 0,
  };
}

export function updateRunSnapshot(
  run: TutorRunSnapshot,
  event: RunnerEvent,
): TutorRunSnapshot {
  if (event.type === "done") return { ...run, status: event.status };
  let text: string;
  if (event.type === "test") {
    text = (event.passed ? "PASS " : "FAIL ") + event.name;
    if (!event.passed && event.detail) text += "\n" + event.detail;
  } else if (event.type === "error") {
    text = "ERROR " + event.text;
  } else {
    text = event.level.toUpperCase() + " " + (event.expandedText ?? event.text);
    if (event.truncated) text += " [Runner output limit reached]";
  }
  const marker = "\n[Further run output omitted]";
  let output = run.output;
  if (!output.endsWith(marker)) {
    const combined = output + (output ? "\n" : "") + text;
    output =
      combined.length > TUTOR_LIMITS.runOutputChars
        ? combined.slice(0, TUTOR_LIMITS.runOutputChars - marker.length) +
          marker
        : combined;
  }
  return {
    ...run,
    output,
    passed: run.passed + (event.type === "test" && event.passed ? 1 : 0),
  };
}
