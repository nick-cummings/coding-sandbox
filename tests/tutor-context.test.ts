import assert from "node:assert/strict";
import test from "node:test";
import {
  createRunSnapshot,
  tutorThreadKey,
  updateRunSnapshot,
} from "../src/tutor-context";
import { TUTOR_LIMITS } from "../src/tutor-types";

test("run snapshots preserve their original exercise, language and source", () => {
  const source = "console.log('before editing');";
  const initial = createRunSnapshot("fizzbuzz", "ts", source, true, 3);
  const logged = updateRunSnapshot(initial, {
    type: "log",
    level: "info",
    text: "preview",
    expandedText: "full output",
  });
  const failed = updateRunSnapshot(logged, {
    type: "test",
    name: "handles zero",
    passed: false,
    detail: "Expected []; received undefined",
  });
  const passed = updateRunSnapshot(failed, {
    type: "test",
    name: "handles one",
    passed: true,
    detail: "",
  });
  const complete = updateRunSnapshot(passed, {
    type: "done",
    status: "completed",
  });
  assert.equal(complete.source, source);
  assert.equal(complete.exerciseId, "fizzbuzz");
  assert.equal(complete.language, "ts");
  assert.equal(complete.mode, "tests");
  assert.equal(complete.status, "completed");
  assert.equal(complete.passed, 1);
  assert.equal(complete.total, 3);
  assert.match(
    complete.output,
    /INFO full output\nFAIL handles zero\nExpected \[\]; received undefined\nPASS handles one/,
  );
  assert.equal(initial.output, "");
  assert.notEqual(
    tutorThreadKey("fizzbuzz", "ts"),
    tutorThreadKey("fizzbuzz", "js"),
  );
  assert.notEqual(
    tutorThreadKey("fizzbuzz", "ts"),
    tutorThreadKey("binary-search", "ts"),
  );
});

test("run output is bounded with an explicit omission marker while test counts still update", () => {
  let snapshot = createRunSnapshot("fizzbuzz", "js", "// draft", true, 2);
  snapshot = updateRunSnapshot(snapshot, {
    type: "error",
    text: "x".repeat(TUTOR_LIMITS.runOutputChars * 2),
  });
  assert.equal(snapshot.output.length, TUTOR_LIMITS.runOutputChars);
  assert.match(snapshot.output, /\[Further run output omitted\]$/);
  const bounded = snapshot.output;
  snapshot = updateRunSnapshot(snapshot, {
    type: "test",
    name: "passes",
    passed: true,
    detail: "",
  });
  assert.equal(snapshot.output, bounded);
  assert.equal(snapshot.passed, 1);
  assert.equal(
    updateRunSnapshot(snapshot, { type: "done", status: "timeout" }).status,
    "timeout",
  );
});

test("plain Run keeps test total zero and records runner truncation", () => {
  const snapshot = createRunSnapshot("fizzbuzz", "js", "// draft", false, 10);
  assert.equal(snapshot.total, 0);
  assert.equal(snapshot.mode, "run");
  const result = updateRunSnapshot(snapshot, {
    type: "log",
    level: "log",
    text: "many rows",
    truncated: true,
  });
  assert.match(result.output, /\[Runner output limit reached\]/);
});
