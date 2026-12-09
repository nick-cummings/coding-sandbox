import type { Language } from "./exercises.ts";

interface FormattedCode {
  formatted: string;
  cursorOffset: number;
}

export async function formatCode(
  source: string,
  language: Language,
  cursorOffset: number,
): Promise<FormattedCode> {
  const [prettier, estree, parserPlugin] = await Promise.all([
    import("prettier/standalone"),
    import("prettier/plugins/estree"),
    language === "ts"
      ? import("prettier/plugins/typescript")
      : import("prettier/plugins/babel"),
  ]);
  const result = await prettier.formatWithCursor(source, {
    parser: language === "ts" ? "typescript" : "babel",
    plugins: [estree, parserPlugin],
    cursorOffset,
  });

  // Prettier returns -1 when the formatted document is empty.
  return {
    formatted: result.formatted,
    cursorOffset: Math.max(0, result.cursorOffset),
  };
}
