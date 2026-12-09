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
    const maxLength = 2400;
    const trim = (s: string) =>
      s.length > maxLength ? s.slice(0, maxLength - 1) + "…" : s;
    let count = 0;
    function format(
      value: unknown,
      nested = false,
      seen = new Set<object>(),
      depth = 0,
    ): string {
      if (typeof value === "string")
        return nested ? trim(JSON.stringify(trim(value))) : trim(value);
      if (typeof value === "bigint") return String(value) + "n";
      if (typeof value === "function")
        return "[Function " + (value.name || "anonymous") + "]";
      if (typeof value !== "object" || value === null) return String(value);
      if (value instanceof Error)
        return trim(value.name + ": " + value.message);
      if (value instanceof Date)
        return isNaN(value.getTime()) ? "Invalid Date" : value.toISOString();
      if (value instanceof RegExp) return String(value);
      if (depth >= 5) return Array.isArray(value) ? "[…]" : "{…}";
      if (seen.has(value)) return "[Circular]";
      seen.add(value);
      let answer: string;
      try {
        const array = Array.isArray(value);
        if (value instanceof Map || value instanceof Set) {
          const entries = [];
          for (const item of value) {
            if (entries.length === 20) {
              entries.push("…");
              break;
            }
            entries.push(format(item, true, seen, depth + 1));
          }
          return trim(
            (value instanceof Map ? "Map" : "Set") +
              "(" +
              value.size +
              ") { " +
              entries.join(", ") +
              " }",
          );
        }
        const fields: string[] = [];
        let size = 0;
        for (const key of Object.keys(value)) {
          if (fields.length === 35 || size >= maxLength) {
            fields.push("…");
            break;
          }
          const val = format(
            (value as Record<string, unknown>)[key],
            true,
            seen,
            depth + 1,
          );
          const field = array ? val : JSON.stringify(trim(key)) + ": " + val;
          fields.push(field);
          size += field.length;
        }
        answer = (array ? "[" : "{") + fields.join(", ") + (array ? "]" : "}");
      } catch {
        answer = "[Unprintable object]";
      } finally {
        seen.delete(value);
      }
      return trim(answer);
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
      const text = trim(
        values
          .slice(0, 30)
          .map((v) => format(v))
          .join(" "),
      );
      send({ type: "log", level, text });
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
      send({ type: "error", text: trim(format(error)) });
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
            : trim(
                "Expected " +
                  format(test.expected, true) +
                  " · Received " +
                  format(value, true),
              );
          send({ type: "test", name: test.name, passed, detail });
        } catch (error) {
          send({
            type: "test",
            name: test.name,
            passed: false,
            detail: trim(format(error)),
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
