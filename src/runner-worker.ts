// Compiled into a standalone classic worker. It receives a private MessagePort
// so ordinary postMessage calls in a snippet cannot impersonate test results.
function startExecution(
  program: (
    runTest: (
      index: number,
      calculate: () => Promise<unknown>,
    ) => Promise<void>,
  ) => Promise<unknown>,
): void {
  type Level = "log" | "warn" | "error" | "info";
  interface TestCase {
    name: string;
    expected: unknown;
  }
  const scope = globalThis as unknown as {
    onmessage: ((event: MessageEvent<readonly TestCase[]>) => void) | null;
    setTimeout: Window["setTimeout"];
    clearTimeout: Window["clearTimeout"];
    setInterval: Window["setInterval"];
    clearInterval: Window["clearInterval"];
    console: Console;
    addEventListener: typeof addEventListener;
  };
  scope.onmessage = async (event) => {
    scope.onmessage = null;
    const port = event.ports[0];
    if (!port) return;
    const send = port.postMessage.bind(port);
    const tests = event.data;
    const previewLength = 2400;
    const rowLimit = 128 * 1024;
    let expandedBudget = 2 * 1024 * 1024;
    let count = 0;
    const preview = (text: string) =>
      text.length > previewLength
        ? text.slice(0, previewLength - 1) + "…"
        : text;

    function render(
      values: readonly unknown[],
      limit: number,
      quoteStrings = false,
    ): { text: string; truncated: boolean } {
      let text = "";
      let full = false;
      let depthLimited = false;
      const ancestors = new Set<object>();
      // One shared budget for all arguments and descendants. Stop traversing
      // as soon as the next character would no longer be visible.
      function append(fragment: string): void {
        const room = limit - text.length;
        if (fragment.length > room) {
          text += fragment.slice(0, room);
          full = true;
        } else {
          text += fragment;
        }
      }
      function quoted(value: string): void {
        // Bound the temporary allocation even for a string full of escapes.
        append(JSON.stringify(value.slice(0, limit - text.length + 1)));
      }
      function write(value: unknown, nested: boolean, depth: number): void {
        if (full) return;
        if (typeof value === "string") {
          if (nested) quoted(value);
          else append(value);
        } else if (typeof value === "bigint") {
          append(String(value) + "n");
        } else if (typeof value === "function") {
          append("[Function " + (value.name || "anonymous") + "]");
        } else if (typeof value !== "object" || value === null) {
          append(String(value));
        } else if (value instanceof Error) {
          append(value.name + ": " + value.message);
        } else if (value instanceof Date) {
          append(isNaN(value.getTime()) ? "Invalid Date" : value.toISOString());
        } else if (value instanceof RegExp) {
          append(String(value));
        } else if (ancestors.has(value)) {
          append("[Circular]");
        } else if (depth >= 40) {
          append(Array.isArray(value) ? "[…]" : "{…}");
          depthLimited = true;
        } else {
          const start = text.length;
          ancestors.add(value);
          try {
            if (Array.isArray(value)) {
              append("[");
              for (let i = 0; i < value.length && !full; i++) {
                if (i) append(", ");
                if (Object.hasOwn(value, i)) write(value[i], true, depth + 1);
                else append("<empty>");
              }
              append("]");
            } else if (value instanceof Map || value instanceof Set) {
              append(
                (value instanceof Map ? "Map" : "Set") +
                  "(" +
                  value.size +
                  ") { ",
              );
              let first = true;
              for (const entry of value) {
                if (full) break;
                if (!first) append(", ");
                first = false;
                write(entry, true, depth + 1);
              }
              append(" }");
            } else {
              append("{");
              let first = true;
              for (const key in value) {
                if (full) break;
                if (!Object.hasOwn(value, key)) continue;
                if (!first) append(", ");
                first = false;
                quoted(key);
                append(": ");
                if (!full)
                  write(
                    (value as Record<string, unknown>)[key],
                    true,
                    depth + 1,
                  );
              }
              append("}");
            }
          } catch {
            text = text.slice(0, start);
            append("[Unprintable object]");
          } finally {
            ancestors.delete(value);
          }
        }
      }
      for (let i = 0; i < values.length && !full; i++) {
        if (i) append(" ");
        write(values[i], quoteStrings, 0);
      }
      return {
        text: full ? text.slice(0, limit - 1) + "…" : text,
        truncated: full || depthLimited,
      };
    }
    function log(level: Level, values: unknown[]): void {
      if (count > 150) return;
      if (count++ === 150) {
        send({
          type: "log",
          level: "warn",
          text: "Console limit reached (150 messages). Further output is hidden.",
        });
        return;
      }
      const limit = Math.max(previewLength, Math.min(rowLimit, expandedBudget));
      const { text, truncated } = render(values, limit);
      const expanded = text.length > previewLength;
      if (expanded) expandedBudget -= text.length;
      send({
        type: "log",
        level,
        text: preview(text),
        ...(expanded ? { expandedText: text } : {}),
        ...(truncated ? { truncated: true } : {}),
      });
    }
    for (const level of ["log", "warn", "error", "info"] as const) {
      scope.console[level] = (...args: unknown[]) => log(level, args);
    }
    function equal(
      a: unknown,
      b: unknown,
      seen = new WeakMap<object, WeakSet<object>>(),
    ): boolean {
      if (Object.is(a, b)) return true;
      if (typeof a !== "object" || !a || typeof b !== "object" || !b)
        return false;
      if (
        Object.prototype.toString.call(a) !== Object.prototype.toString.call(b)
      )
        return false;
      if (a instanceof Date && b instanceof Date)
        return Object.is(a.valueOf(), b.valueOf());
      if (a instanceof RegExp && b instanceof RegExp)
        return a.source === b.source && a.flags === b.flags;
      const paired = seen.get(a);
      if (paired?.has(b)) return true;
      if (paired) paired.add(b);
      else seen.set(a, new WeakSet([b]));
      if (a instanceof Set && b instanceof Set)
        return a.size === b.size && [...a].every((v) => b.has(v));
      if (a instanceof Map && b instanceof Map)
        return (
          a.size === b.size &&
          [...a].every(([k, v]) => b.has(k) && equal(v, b.get(k), seen))
        );
      if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length)
        return false;
      if (a instanceof ArrayBuffer && b instanceof ArrayBuffer)
        return equal(new Uint8Array(a), new Uint8Array(b), seen);
      if (a instanceof DataView && b instanceof DataView)
        return equal(
          new Uint8Array(a.buffer, a.byteOffset, a.byteLength),
          new Uint8Array(b.buffer, b.byteOffset, b.byteLength),
          seen,
        );
      const keys = Object.keys(a);
      if (keys.length !== Object.keys(b).length) return false;
      return keys.every(
        (k) =>
          Object.hasOwn(b, k) &&
          equal(
            (a as Record<string, unknown>)[k],
            (b as Record<string, unknown>)[k],
            seen,
          ),
      );
    }
    let finished = false;
    function fail(error: unknown): void {
      if (finished) return;
      finished = true;
      send({ type: "error", text: render([error], previewLength).text });
      send({ type: "done", status: "error" });
    }
    scope.addEventListener("unhandledrejection", (event) => {
      event.preventDefault();
      fail((event as PromiseRejectionEvent).reason);
    });
    scope.addEventListener("error", (event) => {
      event.preventDefault();
      const e = event as ErrorEvent;
      fail(e.error ?? e.message);
    });
    const nativeTimeout = scope.setTimeout.bind(scope);
    const nativeInterval = scope.setInterval.bind(scope);
    const nativeClear = scope.clearTimeout.bind(scope);
    const pending = new Set<number>();
    let active = 0;
    // A callback may start another timer or return a promise. Keep the worker
    // alive until both scheduled timers and outstanding callbacks have settled.
    function schedule(
      repeat: boolean,
      handler: TimerHandler,
      delay?: number,
      ...args: unknown[]
    ): number {
      if (typeof handler !== "function")
        throw new TypeError("Use a function as the timer callback.");
      const start = repeat ? nativeInterval : nativeTimeout;
      const id = start(() => {
        if (!repeat) pending.delete(id);
        active++;
        try {
          Promise.resolve(handler(...args))
            .catch(fail)
            .finally(() => {
              active--;
            });
        } catch (error) {
          active--;
          fail(error);
        }
      }, delay);
      pending.add(id);
      return id;
    }
    scope.setTimeout = (fn, ms, ...args) => schedule(false, fn, ms, ...args);
    scope.setInterval = (fn, ms, ...args) => schedule(true, fn, ms, ...args);
    scope.clearTimeout = scope.clearInterval = (id) => {
      if (id !== undefined) pending.delete(id);
      nativeClear(id);
    };
    try {
      const result = await program(async (index, calculate) => {
        const test = tests[index];
        if (!test) return;
        try {
          const value = await calculate();
          const passed = equal(value, test.expected);
          const detail = passed
            ? "Matched expected output."
            : preview(
                "Expected " +
                  render([test.expected], previewLength, true).text +
                  " · Received " +
                  render([value], previewLength, true).text,
              );
          send({ type: "test", name: test.name, passed, detail });
        } catch (error) {
          send({
            type: "test",
            name: test.name,
            passed: false,
            detail: render([error], previewLength).text,
          });
        }
      });
      if (result !== undefined) log("log", [result]);
      do {
        await new Promise<void>((resolve) => nativeTimeout(resolve, 10));
      } while (!finished && (pending.size || active));
      if (!finished) {
        finished = true;
        send({ type: "done", status: "completed" });
      }
    } catch (error) {
      fail(error);
    }
  };
}
