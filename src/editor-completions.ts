import {
  ifNotIn,
  type CompletionContext,
  type CompletionSource,
} from "@codemirror/autocomplete";
import type {
  CompletionRequest,
  CompletionResponse,
  ScriptCompletions,
} from "./completion-types";
import type { Language } from "./exercises";

let worker: Worker | undefined;
let nextId = 0;
let pending:
  | { id: number; resolve: (result: ScriptCompletions | null) => void }
  | undefined;

function settle(result: ScriptCompletions | null): void {
  pending?.resolve(result);
  pending = undefined;
}

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("./completion-worker.ts", import.meta.url), {
    type: "module",
  });
  worker.onmessage = ({ data }: MessageEvent<CompletionResponse>) => {
    if (pending?.id === data.id) settle(data.result);
  };
  worker.onerror = worker.onmessageerror = () => {
    worker?.terminate();
    worker = undefined;
    settle(null);
  };
  return worker;
}

function request(context: CompletionContext, language: Language) {
  const id = ++nextId;
  const service = getWorker();
  settle(null);
  return new Promise<ScriptCompletions | null>((resolve) => {
    pending = { id, resolve };
    context.addEventListener(
      "abort",
      () => {
        if (pending?.id === id) settle(null);
      },
      { onDocChange: true },
    );
    const message: CompletionRequest = {
      id,
      language,
      source: context.state.doc.toString(),
      position: context.pos,
    };
    service.postMessage(message);
  });
}

export function editorCompletions(language: Language): CompletionSource {
  return ifNotIn(["LineComment", "BlockComment", "RegExp"], async (context) => {
    if (
      !context.explicit &&
      !context.matchBefore(/[.\p{ID_Continue}$\u200c\u200d]$/u)
    )
      return null;
    const result = await request(context, language);
    const view = context.view;
    if (
      !result ||
      context.aborted ||
      (view &&
        (!view.hasFocus ||
          view.state.doc !== context.state.doc ||
          view.state.selection.main.head !== context.pos))
    )
      return null;
    return { ...result, validFor: /^[\p{ID_Continue}$\u200c\u200d]*$/u };
  });
}
