import assert from "node:assert/strict";
import type { TutorRequest, TutorStreamEvent } from "../src/tutor-types.js";

const url = process.env.TUTOR_URL;
assert(url, "TUTOR_URL must be configured");

const payload: TutorRequest = {
  exerciseId: "fizzbuzz",
  language: "ts",
  source: "function fizzBuzz(n: number): string[] { return []; }",
  latestRun: null,
  messages: [
    {
      role: "user",
      text:
        "Inspect this exercise's official stored reference solution. What is the exact " +
        "name of the array variable that receives the push calls, and what is the " +
        "numeric divisibility condition for FizzBuzz? Answer concisely without " +
        "pasting the code or searching the web.",
    },
  ],
};

async function check(): Promise<void> {
  const response = await fetch(url!, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(95_000),
  });
  assert.equal(response.status, 200, "Tutor endpoint must accept a valid request");
  assert.match(response.headers.get("content-type") ?? "", /text\/event-stream/);
  const body = await response.text();
  const events: TutorStreamEvent[] = body
    .split(/\r?\n\r?\n/)
    .flatMap((block) => {
      const data = block
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n");
      return data ? [JSON.parse(data) as TutorStreamEvent] : [];
    });
  const error = events.find((event) => event.type === "error");
  if (error?.type === "error") throw new Error(error.message);
  const last = events.at(-1);
  assert(last?.type === "done", "Tutor reply must end with a completed event");
  assert.match(last.text, /\blabels\b/i, "The tutor must recognize the exact reference variable name");
  assert.match(last.text, /\b15\b/, "The tutor must recognize the reference's combined-divisor check");
  console.log("Live tutor identified the exercise's exact reference variable and condition.");

  const previous = `function isPalindrome(text: string): boolean {
    const cleaned = text.replace(/[^A-Za-z0-9]/g, "").toLowerCase();
    for (let i = 0; i <= Math.floor(cleaned.length / 2); i++) {
      if (cleaned.at(i) !== cleaned.at(-(i + 1))) return false;
    }
    return true;
  }`;
  const current = previous.replace("i <= Math.floor", "i < Math.floor");
  const revisionPrompt: TutorRequest = {
    exerciseId: "valid-palindrome",
    language: "ts",
    source: current,
    latestRun: null,
    revisions: [{ question: "Why is there an extra comparison?", source: previous }],
    messages: [
      { role: "user", text: "Why is there an extra comparison?" },
      { role: "assistant", text: "Your prior code appears to include a redundant pair at the midpoint." },
      {
        role: "user",
        text: "How about now? Identify the exact loop-condition change compared with my earlier draft, and say whether the redundant comparison was removed. Do not search the web.",
      },
    ],
  };
  const revisionResponse = await fetch(url!, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(revisionPrompt),
    signal: AbortSignal.timeout(95_000),
  });
  assert.equal(revisionResponse.status, 200);
  const revisionEvents: TutorStreamEvent[] = (await revisionResponse.text())
    .split(/\\r?\\n\\r?\\n/)
    .flatMap((block) => {
      const data = block.split(/\\r?\\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart()).join("\\n");
      return data ? [JSON.parse(data) as TutorStreamEvent] : [];
    });
  const revisionError = revisionEvents.find((event) => event.type === "error");
  if (revisionError?.type === "error") throw new Error(revisionError.message);
  const answer = revisionEvents.at(-1);
  assert(answer?.type === "done", "Tutor must complete its revision comparison");
  assert.match(answer.text, /<=/, "Tutor must identify the old <= comparison");
  assert.match(answer.text, /(?<![=])<(?![=])/, "Tutor must identify the new < comparison");
  assert.doesNotMatch(answer.text, /(?:cannot|can't|don't) (?:see|access) (?:the |your )?(?:current|new|updated) (?:code|draft)/i);
  console.log("Live tutor recognized the user's edit from <= to < between code snapshots.");
}

let lastError: unknown;
for (let attempt = 0; attempt < 3; attempt++) {
  try {
    await check();
    lastError = undefined;
    break;
  } catch (error) {
    lastError = error;
    if (attempt < 2) await new Promise<void>((resolve) => setTimeout(resolve, 15_000));
  }
}
if (lastError) throw lastError;
