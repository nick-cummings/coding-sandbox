import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTypeLibraries } from "../build/type-libraries";
import { createCompletionService } from "../src/completion-service";
import type { Language } from "../src/exercises";

const complete = createCompletionService(loadTypeLibraries());
function atCaret(source: string, language: Language = "ts") {
  const position = source.indexOf("¦");
  assert.ok(position >= 0, "missing test caret");
  return complete({ source: source.replace("¦", ""), language, position });
}

for (const language of ["ts", "js"] as const) {
  test(
    language +
      " infers members on a chained array call before existing parentheses",
    () => {
      const parameter = language === "ts" ? "text: string" : "text";
      const source = `function backwards(${parameter}) { return Array.from(text).re¦().join(""); }`;
      const result = atCaret(source, language);
      assert.ok(result);
      assert.equal(source.slice(result.from, result.to), "re");
      assert.ok(
        result.options.some(
          ({ label, type }) => label === "reverse" && type === "method",
        ),
      );
      assert.ok(result.options.some(({ label }) => label === "reduce"));
      assert.ok(
        result.options.some(
          ({ label, type }) => label === "length" && type === "property",
        ),
      );
      assert.ok(!result.options.some(({ label }) => label === "toUpperCase"));
    },
  );
}

test("inferred objects, optional chaining, and declarations stay specific to the current draft", () => {
  const before = atCaret(
    "const row = { title: 'A', normalize() {} }; row?.¦",
    "js",
  );
  assert.deepEqual(before?.options.map(({ label }) => label).sort(), [
    "normalize",
    "title",
  ]);
  const after = atCaret("const row = { score: 3 }; row.¦", "js");
  assert.deepEqual(
    after?.options.map(({ label }) => label),
    ["score"],
  );
  const typed = atCaret(
    "interface Row { id: number }; function read(row: Row) { return row.i¦ }",
  );
  assert.deepEqual(typed?.options, [{ label: "id", type: "property" }]);
  const local = atCaret("function parseTitle() {}\nparseT¦");
  assert.ok(
    local?.options.some(
      ({ label, type }) => label === "parseTitle" && type === "function",
    ),
  );
});

test("replacement covers the identifier but preserves its surrounding expression", () => {
  const source = 'const xs = [1]; xs.re¦vers().join(",");';
  const result = atCaret(source);
  assert.ok(result);
  const text = source.replace("¦", "");
  assert.equal(text.slice(result.from, result.to), "revers");
  assert.equal(
    text.slice(0, result.from) + "reverse" + text.slice(result.to),
    'const xs = [1]; xs.reverse().join(",");',
  );
  const afterDot = atCaret("const xs = [1]; xs.¦");
  assert.ok(afterDot && afterDot.from === afterDot.to);
  assert.ok(afterDot.options.some(({ label }) => label === "map"));
});

test("does not offer ordinary completions in a comment or literal and rejects out-of-range cursors", () => {
  assert.equal(atCaret("const xs = [1]; // xs.¦"), null);
  assert.equal(atCaret('const text = "xs.¦";'), null);
  assert.equal(complete({ source: "", language: "ts", position: 4 }), null);
});
