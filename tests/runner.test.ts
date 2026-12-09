import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createContext, Script } from "node:vm";
import { compileProgram, transpile } from "../src/runner-compile";
import type { RunnerEvent, RunRequest } from "../src/runner-types";
import { runCode } from "../src/runner";

const runtime = transpile(
  readFileSync(new URL("../src/runner-worker.ts", import.meta.url), "utf8"),
  "runtime.ts",
);

async function execute(request: RunRequest): Promise<RunnerEvent[]> {
  const events: RunnerEvent[] = [];
  // Each example gets an independent runtime and test port. Browser end-to-end
  // cases exercise the actual frame, worker, CSP and stop controls.
  const bridge = new MessageChannel();
  const context = createContext({
    console: {},
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    addEventListener() {},
  });
  try {
    new Script(compileProgram(request, runtime)).runInContext(context, {
      timeout: 1000,
    });
    const completed = new Promise<void>((resolve) => {
      bridge.port1.onmessage = (e: MessageEvent<RunnerEvent>) => {
        events.push(e.data);
        if (e.data.type === "done") resolve();
      };
    });
    // In a real browser expected values are delivered through structured clone
    // into the worker's own realm.
    const data = new Script(
      "JSON.parse(" + JSON.stringify(JSON.stringify(request.tests ?? [])) + ")",
    ).runInContext(context);
    context.onmessage({ ports: [bridge.port2], data });
    await completed;
    return events;
  } finally {
    bridge.port1.close();
    bridge.port2.close();
  }
}

test("JavaScript final promises, explicit console levels, and mixed values", async () => {
  const events = await execute({
    language: "js",
    source:
      'console.info("start"); console.warn(0, false, null, undefined); console.error("example"); Promise.resolve(42)',
  });
  assert.deepEqual(events, [
    { type: "log", level: "info", text: "start" },
    { type: "log", level: "warn", text: "0 false null undefined" },
    { type: "log", level: "error", text: "example" },
    { type: "log", level: "log", text: "42" },
    { type: "done", status: "completed" },
  ]);
});
test("TypeScript erases types and evaluates awaited examples in the declaration scope", async () => {
  const tests = [
    { name: "correct", expression: "makePair(2)", expected: { z: 3, a: [2] } },
    { name: "mismatch", expression: "makePair(2)", expected: { z: 2, a: [2] } },
    {
      name: "throws",
      expression: 'Promise.reject(new Error("bad sample"))',
      expected: null,
    },
    { name: "continues", expression: "privateConstant + 1", expected: 4 },
  ];
  const events = await execute({
    language: "ts",
    source:
      "type Pair = { a: number[]; z: number }; const privateConstant = 3; async function makePair(x: number): Promise<Pair> { return { a: [x], z: 3 }; }",
    tests,
  });
  const checks = events.filter((e) => e.type === "test");
  assert.deepEqual(
    checks.map((e) => [e.name, e.passed]),
    [
      ["correct", true],
      ["mismatch", false],
      ["throws", false],
      ["continues", true],
    ],
  );
  assert.match(checks[1]!.detail, /Expected.*Received/);
  assert.match(checks[2]!.detail, /bad sample/);
  assert.deepEqual(events.at(-1), { type: "done", status: "completed" });
});
test("a timer, a promise continuation, and a nested timer all finish before done", async () => {
  const events = await execute({
    language: "js",
    source:
      'setTimeout(async () => { await Promise.resolve(); console.log("first"); setTimeout(() => console.log("second"), 20); }, 5);',
  });
  assert.deepEqual(
    events.map((e) => (e.type === "log" ? e.text : e.type)),
    ["first", "second", "done"],
  );
});
test("a periodic timer that clears itself completes", async () => {
  const events = await execute({
    language: "js",
    source:
      "let n=0; const id=setInterval(() => { if (++n === 2) { clearInterval(id); console.log(n); } }, 2);",
  });
  assert.deepEqual(
    events.map((e) => (e.type === "log" ? e.text : e.type)),
    ["2", "done"],
  );
});
test("runtime rejection and timer callback throw report errors", async () => {
  for (const source of [
    'await Promise.reject(new Error("nope"));',
    'setTimeout(() => { throw new Error("nope"); }, 2);',
  ]) {
    const events = await execute({ language: "js", source });
    assert.ok(events.some((e) => e.type === "error" && /nope/.test(e.text)));
    assert.deepEqual(events.at(-1), { type: "done", status: "error" });
  }
});
test("console strings and counts are bounded and circular objects are printable", async () => {
  const events = await execute({
    language: "js",
    source:
      'const x={}; x.x=x; console.log(x); console.log("a".repeat(6000)); for(let i=0;i<1000;i++) console.log(i);',
  });
  const logs = events.filter((e) => e.type === "log");
  assert.equal(logs.length, 151);
  assert.match(logs[0]!.text, /Circular/);
  assert.ok(logs[1]!.text.length <= 2400);
  assert.match(logs.at(-1)!.text, /limit/i);
});
test("logged arrays and final expressions show every FizzBuzz item inline", async () => {
  const events = await execute({
    language: "js",
    source: `const values = Array.from({length: 100}, (_, i) => {
      const n = i + 1;
      return (n % 3 ? "" : "Fizz") + (n % 5 ? "" : "Buzz") || String(n);
    }); console.log(values); values;`,
  });
  const logs = events.filter((e) => e.type === "log");
  assert.equal(logs.length, 2);
  for (const log of logs) {
    const values: unknown[] = JSON.parse(log.text);
    assert.equal(values.length, 100);
    assert.deepEqual(values.slice(-3), ["98", "Fizz", "Buzz"]);
    assert.equal(log.expandedText, undefined);
    assert.equal(log.truncated, undefined);
  }
});
test("complete large arrays can be inspected through the final element", async () => {
  const events = await execute({
    language: "ts",
    source: "Array.from({length: 10000}, (_, i): string => String(i + 1))",
  });
  const [log] = events;
  assert.ok(log?.type === "log" && log.expandedText);
  assert.ok(log.text.length <= 2400 && log.text.endsWith("…"));
  assert.deepEqual(
    JSON.parse(log.expandedText),
    Array.from({ length: 10000 }, (_, i) => String(i + 1)),
  );
  assert.equal(log.truncated, undefined);
});
test("maps, sets, objects and argument lists have no fixed entry cutoff", async () => {
  const events = await execute({
    language: "js",
    source: `const pairs=Array.from({length: 50},(_,i)=>[i,i]);
      console.log(new Map(pairs)); console.log(new Set(pairs.map(p=>p[0])));
      console.log(Object.fromEntries(pairs)); console.log(...pairs.map(p=>p[0]));`,
  });
  const logs = events.filter((event) => event.type === "log");
  assert.match(logs[0]!.text, /Map\(50\).*\[49, 49\] \}$/);
  assert.match(logs[1]!.text, /Set\(50\).*48, 49 \}$/);
  assert.equal(Object.keys(JSON.parse(logs[2]!.text)).length, 50);
  assert.match(logs[3]!.text, / 48 49$/);
});
test("output flags row and depth limits and bounds total expanded text per run", async () => {
  const events = await execute({
    language: "js",
    source: `console.log(new Array(2**32-1));
      let deep = []; for (let i=0;i<100;i++) deep = [deep]; console.log(deep);
      const large = "x".repeat(150000); for (let i=0;i<18;i++) console.log(large);
      console.log("still available");`,
  });
  const logs = events.filter((e) => e.type === "log");
  assert.match(logs[0]!.text, /<empty>/);
  assert.equal(logs[0]!.truncated, true);
  assert.equal(logs[1]!.truncated, true);
  assert.match(logs[1]!.text, /…/);
  assert.equal(logs[2]!.expandedText?.length, 128 * 1024);
  assert.equal(logs[2]!.truncated, true);
  assert.equal(logs.at(-2)?.expandedText, undefined);
  assert.equal(logs.at(-2)?.truncated, true);
  assert.ok(
    logs.reduce((sum, e) => sum + (e.expandedText?.length ?? 0), 0) <=
      2 * 1024 * 1024,
  );
  assert.deepEqual(logs.at(-1), {
    type: "log",
    level: "log",
    text: "still available",
  });
});
test("source syntax, imports and oversized submissions give actionable errors", () => {
  assert.throws(
    () => compileProgram({ language: "ts", source: "const x: =" }, runtime),
    /Line 1/,
  );
  assert.throws(
    () =>
      compileProgram(
        { language: "js", source: "import x from './x';" },
        runtime,
      ),
    /single file/,
  );
  assert.throws(
    () =>
      compileProgram({ language: "js", source: " ".repeat(100001) }, runtime),
    /100,000/,
  );
  assert.throws(
    () =>
      new Script(
        compileProgram(
          { language: "js", source: "const x: number = 1;" },
          runtime,
        ),
      ),
    /type annotations|Unexpected|initializer/i,
  );
});
test("stopping before startup resolves exactly once without booting a compiler", async () => {
  const events: RunnerEvent[] = [];
  const run = runCode({ source: "while(true){}", language: "js" }, (e) =>
    events.push(e),
  );
  run.stop();
  run.stop();
  await run.done;
  assert.deepEqual(events, [{ type: "done", status: "stopped" }]);
});
