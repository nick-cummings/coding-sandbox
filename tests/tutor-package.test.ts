import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import ts from "typescript";

test("the emitted Vercel handler starts in plain Node ESM and serves validation/config errors", async () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const cache = join(root, "node_modules", ".cache");
  await mkdir(cache, { recursive: true });
  const outputDirectory = await mkdtemp(join(cache, "tutor-package-"));
  try {
    const program = ts.createProgram([join(root, "api", "tutor.ts")], {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      strict: true,
      noUncheckedIndexedAccess: true,
      exactOptionalPropertyTypes: true,
      verbatimModuleSyntax: true,
      isolatedModules: true,
      skipLibCheck: true,
      rootDir: root,
      outDir: outputDirectory,
      types: ["node"],
    });
    const emitted = program.emit();
    const errors = [
      ...ts.getPreEmitDiagnostics(program),
      ...emitted.diagnostics,
    ].filter(
      (diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error,
    );
    assert.equal(
      errors.length,
      0,
      errors
        .map((diagnostic) =>
          ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
        )
        .join("\n"),
    );
    assert.equal(emitted.emitSkipped, false);
    await writeFile(
      join(outputDirectory, "package.json"),
      JSON.stringify({ type: "module" }),
    );
    const entry = pathToFileURL(join(outputDirectory, "api", "tutor.js")).href;
    // Do not use tsx or a bundler: Vercel runs the emitted module with Node's
    // ESM resolver, which requires explicit extensions on relative imports.
    const script = `
      import assert from "node:assert/strict";
      const { POST, GET } = await import(${JSON.stringify(entry)});
      assert.equal(GET().status, 405);
      const request = (body) => new Request("https://coding-sandbox.example/api/tutor", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body)
      });
      assert.equal((await POST(request({}))).status, 400);
      const result = await POST(request({
        exerciseId: "fizzbuzz", language: "ts", source: "", latestRun: null,
        messages: [{role: "user", text: "Give me one hint."}]
      }));
      assert.equal(result.status, 503);
      assert.match((await result.json()).error, /OPENAI_API_KEY/);
      process.stdout.write("packaging passed");
    `;
    const executed = await promisify(execFile)(
      process.execPath,
      ["--input-type=module", "-e", script],
      {
        cwd: outputDirectory,
        env: { ...process.env, NODE_OPTIONS: "", OPENAI_API_KEY: "" },
        timeout: 15_000,
      },
    );
    assert.equal(executed.stdout, "packaging passed");
  } finally {
    await rm(outputDirectory, { recursive: true, force: true });
  }
});
