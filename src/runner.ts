import type { RunnerEvent, RunRequest, RunStatus } from "./runner-types";
export type {
  ConsoleLevel,
  RunnerEvent,
  RunnerTest,
  RunRequest,
  RunStatus,
} from "./runner-types";

const executionDeadline = 6000;
const setupDeadline = 45000;

// The opaque frame owns the disposable user worker. The compiler stays outside
// this frame. No application storage, credentials, or server execution is needed.
const sandboxDocument = `<!doctype html><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; worker-src blob:; connect-src 'none'; form-action 'none'; base-uri 'none'">
<script>
addEventListener('message', function connect(event) {
  if (event.source !== parent || !event.ports[0]) return;
  removeEventListener('message', connect);
  const host = event.ports[0];
  let worker;
  let url;
  function finish() {
    if (worker) worker.terminate();
    if (url) URL.revokeObjectURL(url);
  }
  function fail(message) {
    host.postMessage({type:'error',text:message});
    host.postMessage({type:'done',status:'error'});
    finish();
  }
  try {
    url = URL.createObjectURL(new Blob([event.data.program], {type:'text/javascript'}));
    worker = new Worker(url);
    const channel = new MessageChannel();
    channel.port1.onmessage = e => {
      host.postMessage(e.data);
      if (e.data.type === 'done') { channel.port1.close(); finish(); }
    };
    worker.onerror = e => { e.preventDefault(); fail(e.message || 'Could not execute this JavaScript. Check its syntax.'); };
    worker.onmessageerror = () => fail('The worker returned an unreadable message.');
    host.onmessage = () => finish();
    worker.postMessage(event.data.tests, [channel.port2]);
  } catch (error) { fail(String(error)); }
});
</script>`;

export function runCode(
  request: RunRequest,
  onEvent: (event: RunnerEvent) => void,
): { stop(): void; done: Promise<void> } {
  let compiler: Worker | undefined;
  let frame: HTMLIFrameElement | undefined;
  let channel: MessagePort | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let settled = false;
  let resolveDone!: () => void;
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve;
  });

  function finish(status: RunStatus): void {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    if (compiler) compiler.terminate();
    channel?.postMessage("stop");
    channel?.close();
    frame?.remove();
    try {
      onEvent({ type: "done", status });
    } finally {
      resolveDone();
    }
  }
  function fail(message: string): void {
    if (settled) return;
    try {
      onEvent({ type: "error", text: message });
    } finally {
      finish("error");
    }
  }
  function runInFrame(program: string): void {
    frame = document.createElement("iframe");
    frame.hidden = true;
    frame.setAttribute("aria-hidden", "true");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.srcdoc = sandboxDocument;
    frame.onload = () => {
      if (settled || !frame?.contentWindow) return;
      try {
        const bridge = new MessageChannel();
        channel = bridge.port1;
        channel.onmessage = ({ data }: MessageEvent<RunnerEvent>) => {
          if (settled) return;
          if (data.type === "done") finish(data.status);
          else onEvent(data);
        };
        channel.onmessageerror = () =>
          fail("The sandbox returned an unreadable message.");
        const tests =
          request.tests?.map(({ name, expected }) => ({ name, expected })) ??
          [];
        frame.contentWindow.postMessage({ program, tests }, "*", [
          bridge.port2,
        ]);
        clearTimeout(timer);
        timer = setTimeout(() => finish("timeout"), executionDeadline);
      } catch (error) {
        fail(error instanceof Error ? error.message : String(error));
      }
    };
    document.body.append(frame);
  }
  // Register the handle before reporting even a synchronous startup failure.
  queueMicrotask(() => {
    if (settled) return;
    try {
      timer = setTimeout(
        () =>
          fail(
            "The code runner took too long to initialize. Try running again.",
          ),
        setupDeadline,
      );
      compiler = new Worker(
        new URL("./runner-compiler-worker.ts", import.meta.url),
        { type: "module" },
      );
      compiler.onerror = (event) => {
        event.preventDefault();
        fail(event.message || "Could not load the local TypeScript compiler.");
      };
      compiler.onmessageerror = () =>
        fail("The compiler returned an unreadable message.");
      compiler.onmessage = (
        event: MessageEvent<{ error?: string; program?: string }>,
      ) => {
        if (settled) return;
        compiler?.terminate();
        compiler = undefined;
        try {
          if (event.data.error !== undefined) fail(event.data.error);
          else if (typeof event.data.program === "string")
            runInFrame(event.data.program);
          else fail("The compiler did not return a program.");
        } catch (error) {
          fail(error instanceof Error ? error.message : String(error));
        }
      };
      compiler.postMessage(request);
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
    }
  });
  return { done, stop: () => finish("stopped") };
}
