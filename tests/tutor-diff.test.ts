import assert from "node:assert/strict";
import test from "node:test";
import { summarizeRevisionDiff } from "../server/tutor-diff.js";

test("diff shows <= replaced by < without claiming the previous review was wrong", () => {
  const old = "function f(s: string) {\\n  for (let i = 0; i <= Math.floor(s.length / 2); i++) {}\\n}";
  const current = old.replace("i <=", "i <");
  const diff = summarizeRevisionDiff(old, current);
  assert.match(diff, /-  for \\(let i = 0; i <=/);
  assert.match(diff, /\\+  for \\(let i = 0; i </);
  assert.doesNotMatch(diff, /no code edits/i);
});

test("unchanged code explicitly reports no change and insertions/deletions are marked", () => {
  assert.match(summarizeRevisionDiff("abc", "abc"), /No code edits/);
  assert.match(summarizeRevisionDiff("start\\nend", "start\\nadded\\nend"), /\\+added/);
  assert.match(summarizeRevisionDiff("start\\nremoved\\nend", "start\\nend"), /-removed/);
});

test("large edits are bounded without hiding that the diff was truncated", () => {
  const before = Array.from({length: 200}, (_, i) => "before " + i).join("\\n");
  const after = Array.from({length: 200}, (_, i) => "after " + i).join("\\n");
  const result = summarizeRevisionDiff(before, after);
  assert.ok(result.length < 3100);
  assert.match(result, /omitted/);
});
