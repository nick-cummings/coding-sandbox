import { defineConfig, type Plugin } from "vite";
import { loadTypeLibraries } from "./build/type-libraries";
import { tutorApi } from "./build/tutor-api";

const moduleName = "virtual:sandbox-type-libs";
function typeLibraries(): Plugin {
  return {
    name: "sandbox-type-libraries",
    resolveId(id) {
      if (id === moduleName) return "\0" + moduleName;
    },
    load(id) {
      if (id === "\0" + moduleName) {
        return "export default " + JSON.stringify(loadTypeLibraries()) + ";";
      }
    },
  };
}
export default defineConfig({
  optimizeDeps: { include: ["typescript"] },
  plugins: [typeLibraries(), tutorApi()],
  worker: {
    format: "es",
    plugins: () => [typeLibraries()],
    // Both editor suggestions and Run use the same cacheable compiler and declarations.
    rollupOptions: {
      output: {
        manualChunks: {
          "typescript-runtime": ["typescript"],
          "typescript-declarations": [moduleName],
        },
      },
    },
  },
});
