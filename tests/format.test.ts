import assert from "node:assert/strict";
import { test } from "node:test";
import { format } from "prettier";
import { formatCode } from "../src/format.ts";

test("formats JavaScript with Prettier defaults and keeps the caret inside its identifier", async () => {
  const result = await formatCode("const   name='Ada'", "js", 9);
  assert.equal(result.formatted, 'const name = "Ada";\n');
  assert.equal(result.cursorOffset, 7);
});

test("formats TypeScript generics and preserves comments", async () => {
  const result = await formatCode(
    "// First item\nfunction first<T>(xs:T[]){return xs[0]}",
    "ts",
    0,
  );
  assert.equal(
    result.formatted,
    "// First item\nfunction first<T>(xs: T[]) {\n  return xs[0];\n}\n",
  );
});

test("matches the default Node formatter for long calls and is idempotent", async () => {
  const source =
    "console.log('first argument long enough to need wrapping','second argument long enough to need wrapping')";
  const expected = await format(source, { filepath: "solution.js" });
  const first = await formatCode(source, "js", 0);
  assert.equal(first.formatted, expected);
  assert.deepEqual(
    await formatCode(first.formatted, "js", first.cursorOffset),
    first,
  );
});

test("empty and whitespace-only documents leave a valid caret", async () => {
  for (const source of ["", "  \n "]) {
    assert.deepEqual(await formatCode(source, "ts", source.length), {
      formatted: "",
      cursorOffset: 0,
    });
  }
});

test("both parsers report a location for incomplete code", async () => {
  for (const language of ["js", "ts"] as const) {
    await assert.rejects(
      formatCode("const done = 1;\nconst =", language, 0),
      /\(2:\d+\)/,
    );
  }
});
