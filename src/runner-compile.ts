import ts from "typescript";
import type { RunRequest } from "./runner-types";

// This file runs in the compiler worker. The emitted program runs elsewhere.
const options: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleDetection: ts.ModuleDetectionKind.Legacy,
  allowJs: true,
};

export function transpile(source: string, fileName: string): string {
  const result = ts.transpileModule(source, {
    compilerOptions: options,
    fileName,
    reportDiagnostics: true,
  });
  const errors =
    result.diagnostics?.filter(
      (d) => d.category === ts.DiagnosticCategory.Error,
    ) ?? [];
  if (errors.length) {
    throw new SyntaxError(
      errors
        .slice(0, 5)
        .map((d) => {
          const at = d.file?.getLineAndCharacterOfPosition(d.start ?? 0);
          const message = ts.flattenDiagnosticMessageText(d.messageText, "\n");
          return at
            ? "Line " +
                (at.line + 1) +
                ", column " +
                (at.character + 1) +
                ": " +
                message
            : message;
        })
        .join("\n"),
    );
  }
  return result.outputText;
}

export function compileProgram(request: RunRequest, runtime: string): string {
  const { source, language, tests = [] } = request;
  if (source.length > 100_000)
    throw new RangeError("Keep the snippet under 100,000 characters.");
  if (tests.length > 40)
    throw new RangeError("A run supports at most 40 examples.");
  const fileName = language === "ts" ? "snippet.ts" : "snippet.js";
  const parsed = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.ES2022,
    true,
    language === "ts" ? ts.ScriptKind.TS : ts.ScriptKind.JS,
  );
  if (
    parsed.statements.some(
      (s) =>
        ts.isImportDeclaration(s) ||
        ts.isExportDeclaration(s) ||
        ts.isExportAssignment(s) ||
        (ts.canHaveModifiers(s) &&
          ts
            .getModifiers(s)
            ?.some(
              (m) =>
                m.kind === ts.SyntaxKind.ExportKeyword ||
                m.kind === ts.SyntaxKind.DefaultKeyword,
            )),
    )
  ) {
    throw new Error(
      "Use a single file for this exercise. Remove import and export statements before running.",
    );
  }
  // A script-level return would skip the appended checks in the async wrapper.
  function hasScriptReturn(node: ts.Node): boolean {
    if (ts.isFunctionLike(node)) return false;
    if (ts.isReturnStatement(node)) return true;
    return Boolean(ts.forEachChild(node, child => hasScriptReturn(child) || undefined));
  }
  if (hasScriptReturn(parsed)) throw new SyntaxError('A return statement belongs inside a function. Use a final expression to display a script result.');
  // Report syntax on original line numbers before adding the test harness.
  transpile(source, fileName);
  let prefix = "__sandbox";
  const expressions = tests.map((t) => t.expression).join("\n");
  while (source.includes(prefix) || expressions.includes(prefix)) prefix += "_";
  const last = parsed.statements.at(-1);
  let snippet = source;
  let result = "undefined";
  if (last && ts.isExpressionStatement(last)) {
    // Direct timers commonly return a numeric handle and have their own output.
    const expr = last.expression;
    const timer =
      ts.isCallExpression(expr) &&
      ts.isIdentifier(expr.expression) &&
      ["setTimeout", "setInterval", "clearTimeout", "clearInterval"].includes(
        expr.expression.text,
      );
    if (!timer && !ts.isStringLiteral(expr)) {
      snippet =
        source.slice(0, last.getStart(parsed)) +
        "const " +
        prefix +
        "Value = await (" +
        expr.getText(parsed) +
        "\n);";
      result = prefix + "Value";
    } else if (ts.isStringLiteral(expr) && expr.text !== "use strict") {
      snippet =
        source.slice(0, last.getStart(parsed)) +
        "const " +
        prefix +
        "Value = " +
        expr.getText(parsed) +
        ";";
      result = prefix + "Value";
    }
  }
  const checks = tests
    .map(
      (test, i) =>
        "await " +
        prefix +
        "Test(" +
        i +
        ", async () => (\n" +
        test.expression +
        "\n));",
    )
    .join("\n");
  const wrapped =
    "\nstartExecution(async function(" +
    prefix +
    "Test) {\n" +
    snippet +
    "\n;\n" +
    checks +
    "\nreturn " +
    result +
    ";\n});\n";
  // Plain JS is kept as JS so a TypeScript annotation cannot silently be erased.
  return (
    runtime +
    "\n" +
    (language === "ts" ? transpile(wrapped, "snippet.ts") : wrapped)
  );
}
