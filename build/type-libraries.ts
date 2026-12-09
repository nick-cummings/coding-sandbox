import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

// Collect exactly the declaration files referenced by the selected script runtime.
export function loadTypeLibraries(): Record<string, string> {
  const require = createRequire(import.meta.url);
  const libDir = dirname(require.resolve("typescript"));
  const files: Record<string, string> = {};
  function include(name: string): void {
    const path = "/lib." + name + ".d.ts";
    if (Object.hasOwn(files, path)) return;
    const source = readFileSync(join(libDir, path.slice(1)), "utf8");
    files[path] = source;
    for (const match of source.matchAll(
      /\/\/\/\s*<reference\s+lib="([^"]+)"/g,
    )) {
      if (match[1]) include(match[1]);
    }
  }
  for (const name of ["es2023", "webworker", "webworker.iterable"])
    include(name);
  return files;
}
