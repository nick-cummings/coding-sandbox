import runtimeSource from "./runner-worker.ts?raw";
import { compileProgram, transpile } from "./runner-compile";
import { checkTypes } from "./runner-typecheck";
import type { RunRequest } from "./runner-types";

self.onmessage = async (event: MessageEvent<RunRequest>) => {
  try {
    const request = event.data;
    if (request.source.length > 100_000)
      throw new RangeError("Keep the snippet under 100,000 characters.");
    if (request.language === "ts") {
      const diagnostics = await checkTypes(request.source);
      if (diagnostics.length)
        throw new Error(diagnostics.slice(0, 5).join("\n"));
    }
    const runtime = transpile(runtimeSource, "runtime.ts");
    self.postMessage({ program: compileProgram(request, runtime) });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
