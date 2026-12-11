import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

import { exercises, type Language } from "../src/exercises.ts";

const languages: readonly Language[] = ["ts", "js"];

test("catalog provides distinct identifiers and runnable starters for each exercise", () => {
  assert.equal(exercises.length, 17);
  assert.equal(
    new Set(exercises.map((exercise) => exercise.id)).size,
    exercises.length,
  );
  for (const exercise of exercises) {
    assert.ok(exercise.examples.length >= 2, exercise.title);
    assert.ok(exercise.tests.length >= 4, exercise.title);
    assert.ok(exercise.hint.trim(), exercise.title);
    assert.equal(
      new Set(exercise.tests.map((check) => check.name)).size,
      exercise.tests.length,
    );
    for (const language of languages)
      assert.match(exercise.starter[language], /console\.log/);
  }
});

test("application-building projects have multi-operation APIs and realistic tests", () => {
  const projects = exercises.filter((exercise) => exercise.category === "Application building");
  assert.deepEqual(projects.map((project) => project.id), [
    "issue-tracker-service",
    "site-health-monitor",
  ]);
  for (const project of projects) {
    assert.ok(project.description.includes("45 min"), project.id);
    assert.ok(project.constraints.length > 200, project.id);
    assert.ok(project.tests.length >= 8, project.id);
    assert.match(project.starter.ts, /interface |type /);
    assert.ok(project.solution.ts.length > project.starter.ts.length);
  }
});

test("all TypeScript starters and reference solutions pass strict type checking", () => {
  const files = new Map<string, string>();
  for (const { id, starter, solution } of exercises) {
    files.set("/exercises/" + id + "-starter.ts", starter.ts + "\nexport {};");
    files.set(
      "/exercises/" + id + "-solution.ts",
      solution.ts + "\nexport {};",
    );
  }
  const options: ts.CompilerOptions = {
    strict: true,
    noUncheckedIndexedAccess: true,
    exactOptionalPropertyTypes: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
    types: [],
    noEmit: true,
    skipLibCheck: true,
  };
  const host = ts.createCompilerHost(options);
  const readFile = host.readFile.bind(host);
  const fileExists = host.fileExists.bind(host);
  host.readFile = (name) => files.get(name) ?? readFile(name);
  host.fileExists = (name) => files.has(name) || fileExists(name);
  const program = ts.createProgram({
    rootNames: [...files.keys()],
    options,
    host,
  });
  const diagnostics = ts.getPreEmitDiagnostics(program);
  const formatted = ts.formatDiagnostics(diagnostics, {
    getCanonicalFileName: (name) => name,
    getCurrentDirectory: () => process.cwd(),
    getNewLine: () => "\n",
  });
  assert.equal(diagnostics.length, 0, formatted);
});

for (const exercise of exercises) {
  for (const language of languages) {
    const title = exercise.title + " (" + language + ")";
    test(title + " passes the reference cases", { timeout: 6000 }, async () => {
      const source =
        language === "js"
          ? exercise.solution.js
          : ts.transpileModule(exercise.solution.ts, {
              compilerOptions: { target: ts.ScriptTarget.ES2022 },
            }).outputText;
      for (const check of exercise.tests) {
        const context = {
          console: { log() {} },
          URL,
          URLSearchParams,
          setTimeout,
          clearTimeout,
        };
        const value: unknown = await runInNewContext(
          source + "\n;(" + check.expression + ")",
          context,
          {
            filename: exercise.id + "-" + language,
            timeout: 1000,
          },
        );
        // A fresh VM realm has different prototypes. Compare only the JSON data exposed by the runner.
        assert.notEqual(value, undefined, check.name);
        assert.deepEqual(
          JSON.parse(JSON.stringify(value)),
          check.expected,
          check.name,
        );
      }
    });
  }
}
