import ts from "typescript";

const inputPath = "/practice.ts";
export const sandboxCompilerOptions: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  moduleDetection: ts.ModuleDetectionKind.Force,
  strict: true,
  noEmit: true,
  noLib: true,
  types: [],
  skipLibCheck: true,
};

export function createTypeChecker(libraries: Readonly<Record<string, string>>) {
  const declarations = new Map<string, ts.SourceFile>();
  const names = Object.keys(libraries);
  return function checkTypes(source: string): string[] {
    // The runner wraps each script in its own async module scope. Append the marker
    // so top-level await works while preserving the learner’s line numbers.
    const input = ts.createSourceFile(
      inputPath,
      source + "\nexport {};\n",
      ts.ScriptTarget.ES2022,
      true,
    );
    const host: ts.CompilerHost = {
      getSourceFile(path) {
        if (path === inputPath) return input;
        const contents = libraries[path];
        if (contents === undefined) return undefined;
        let file = declarations.get(path);
        if (!file) {
          file = ts.createSourceFile(
            path,
            contents,
            ts.ScriptTarget.ES2022,
            true,
          );
          declarations.set(path, file);
        }
        return file;
      },
      fileExists: (path) =>
        path === inputPath || Object.hasOwn(libraries, path),
      readFile: (path) => (path === inputPath ? source : libraries[path]),
      getDefaultLibFileName: () => "/lib.es2023.d.ts",
      getCurrentDirectory: () => "/",
      getDirectories: () => [],
      getCanonicalFileName: (path) => path,
      useCaseSensitiveFileNames: () => true,
      getNewLine: () => "\n",
      writeFile() {},
    };
    const program = ts.createProgram(
      [inputPath, ...names],
      sandboxCompilerOptions,
      host,
    );
    const diagnostics = [
      ...program.getSyntacticDiagnostics(input),
      ...program.getSemanticDiagnostics(input),
    ];
    return diagnostics.slice(0, 12).map((diagnostic) => {
      const { line, character } = input.getLineAndCharacterOfPosition(
        diagnostic.start ?? 0,
      );
      return `Line ${line + 1}:${character + 1} · TS${diagnostic.code}: ${ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n")}`;
    });
  };
}
