import ts from "typescript";
import type {
  CompletionRequest,
  ScriptCompletion,
  ScriptCompletions,
} from "./completion-types";
import { sandboxCompilerOptions } from "./type-diagnostics";

class DraftSnapshot implements ts.IScriptSnapshot {
  constructor(readonly text: string) {}
  getText(start: number, end: number): string {
    return this.text.slice(start, end);
  }
  getLength(): number {
    return this.text.length;
  }
  getChangeRange(old: ts.IScriptSnapshot): ts.TextChangeRange | undefined {
    if (!(old instanceof DraftSnapshot)) return undefined;
    let start = 0;
    let oldEnd = old.text.length,
      newEnd = this.text.length;
    while (
      start < Math.min(oldEnd, newEnd) &&
      old.text[start] === this.text[start]
    )
      start++;
    while (
      oldEnd > start &&
      newEnd > start &&
      old.text[oldEnd - 1] === this.text[newEnd - 1]
    ) {
      oldEnd--;
      newEnd--;
    }
    return ts.createTextChangeRange(
      ts.createTextSpan(start, oldEnd - start),
      newEnd - start,
    );
  }
}

const completionKinds: Partial<Record<ts.ScriptElementKind, string>> = {
  function: "function",
  "local function": "function",
  constructor: "function",
  method: "method",
  property: "property",
  getter: "property",
  setter: "property",
  accessor: "property",
  class: "class",
  "local class": "class",
  interface: "interface",
  type: "type",
  "type parameter": "type",
  enum: "enum",
  "enum member": "enum",
  module: "namespace",
  keyword: "keyword",
  const: "constant",
};

export function createCompletionService(
  libraries: Readonly<Record<string, string>>,
) {
  const declarations = new Map(
    Object.entries(libraries).map(([name, text]) => [
      name,
      ts.ScriptSnapshot.fromString(text),
    ]),
  );
  const compilerOptions = {
    ...sandboxCompilerOptions,
    allowJs: true,
    checkJs: true,
  };
  let fileName = "/practice.ts";
  let draft = new DraftSnapshot("");
  let version = 0;
  const service = ts.createLanguageService({
    getCompilationSettings: () => compilerOptions,
    getScriptFileNames: () => [fileName, ...declarations.keys()],
    getProjectVersion: () => String(version),
    getScriptVersion: (path) => (path === fileName ? String(version) : "0"),
    getScriptSnapshot: (path) =>
      path === fileName ? draft : declarations.get(path),
    getCurrentDirectory: () => "/",
    getDefaultLibFileName: () => "/lib.es2023.d.ts",
    fileExists: (path) => path === fileName || declarations.has(path),
    readFile: (path) => (path === fileName ? draft.text : libraries[path]),
  });

  return function complete({
    source,
    language,
    position,
  }: Omit<CompletionRequest, "id">): ScriptCompletions | null {
    if (!Number.isInteger(position) || position < 0 || position > source.length)
      return null;
    const path = "/practice." + language;
    if (fileName !== path || draft.text !== source) {
      fileName = path;
      draft = new DraftSnapshot(source);
      version++;
    }
    const info = service.getCompletionsAtPosition(fileName, position, {
      includeCompletionsForModuleExports: false,
      includeCompletionsWithInsertText: true,
      includeCompletionsWithSnippetText: false,
    });
    if (!info) return null;
    const span = info.optionalReplacementSpan;
    const from = span?.start ?? position;
    const to = from + (span?.length ?? 0);
    if (position < from || position > to) return null;
    const options: ScriptCompletion[] = [];
    for (const entry of info.entries) {
      if (
        entry.source ||
        entry.hasAction ||
        entry.isSnippet ||
        entry.kind === ts.ScriptElementKind.warning
      )
        continue;
      // Entries that rewrite additional source (e.g. turning a dot into a
      // bracket) cannot share the menu's identifier replacement range.
      const replacement = entry.replacementSpan;
      if (
        replacement &&
        (replacement.start !== from ||
          replacement.start + replacement.length !== to)
      )
        continue;
      const option: ScriptCompletion = {
        label: entry.name,
        type: completionKinds[entry.kind] ?? "variable",
      };
      if (entry.insertText !== undefined) option.apply = entry.insertText;
      options.push(option);
    }
    return options.length ? { from, to, options } : null;
  };
}
