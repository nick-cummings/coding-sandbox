import libraries from "virtual:sandbox-type-libs";
import { createCompletionService } from "./completion-service";
import type { CompletionRequest, CompletionResponse } from "./completion-types";

const complete = createCompletionService(libraries);
self.onmessage = ({ data }: MessageEvent<CompletionRequest>) => {
  const response: CompletionResponse = { id: data.id, result: complete(data) };
  self.postMessage(response);
};
