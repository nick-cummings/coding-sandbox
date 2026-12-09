import assert from "node:assert/strict";
import { test } from "node:test";
import { loadTypeLibraries } from "../build/type-libraries";
import { createTypeChecker } from "../src/type-diagnostics";

const check = createTypeChecker(loadTypeLibraries());
test("strict diagnostics identify the learner's source line, implicit any, and wrong types", () => {
  const issues = check(
    'function id(x) { return x; }\nconst count: number = "4";',
  );
  assert.match(issues.join("\n"), /Line 1:.*TS7006/);
  assert.match(issues.join("\n"), /Line 2:.*TS2322/);
});
test("supports standard collections, URL, console, timers, generics and top-level await", () => {
  const sample = `async function pause<T>(x:T): Promise<T> {
    await new Promise<void>(resolve => setTimeout(resolve, 1));
    return x;
  }
  const counts = new Map<string, number>([["a", 3]]);
  const vals = [...new URL("https://example.com/?x=1").searchParams.keys()];
  console.log(await pause(Array.from(counts)), vals);`;
  assert.deepEqual(check(sample), []);
});
test("strict null checks reject unsafe property access", () => {
  assert.ok(
    check("function upper(s: string | null) { return s.toUpperCase(); }").some(
      (s) => s.includes("possibly 'null'"),
    ),
  );
});
test("two runs have independent scopes", () => {
  assert.deepEqual(check("const firstRun = 1;"), []);
  assert.ok(
    check("console.log(firstRun);").some((s) => s.includes("Cannot find name")),
  );
});
