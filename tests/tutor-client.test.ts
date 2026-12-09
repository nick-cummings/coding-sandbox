import assert from "node:assert/strict";
import test from "node:test";
import {
  TutorClientError,
  TutorHistory,
  boundTutorHistory,
  formatTutorCitations,
  makeTutorRequest,
  readTutorStream,
  safeResourceUrl,
} from "../src/tutor-client";
import { renderTutorMarkdown } from "../src/tutor-markdown";
import {
  TUTOR_LIMITS,
  type TutorContext,
  type TutorMessage,
  type TutorStreamEvent,
} from "../src/tutor-types";

const context: TutorContext = {
  exerciseId: "fizzbuzz",
  exerciseTitle: "FizzBuzz",
  language: "ts",
  source: "const n: number = 3;",
  latestRun: null,
};
const encode = (event: TutorStreamEvent): string =>
  `data: ${JSON.stringify(event)}\r\n\r\n`;
function response(text: string, chunkSize = 17): Response {
  const bytes = new TextEncoder().encode(text);
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < bytes.length; i += chunkSize)
          controller.enqueue(bytes.slice(i, i + chunkSize));
        controller.close();
      },
    }),
    { headers: { "content-type": "text/event-stream; charset=utf-8" } },
  );
}
const done = (text = "Done."): TutorStreamEvent => ({
  type: "done",
  text,
  citations: [],
});

test("SSE preserves multibyte text across single-byte chunks, CRLF and comments", async () => {
  const events: TutorStreamEvent[] = [];
  const first: TutorStreamEvent = { type: "delta", text: "Résumé 👋" };
  const last = done("Résumé 👋");
  await readTutorStream(
    response(": heartbeat\r\n\r\n" + encode(first) + encode(last), 1),
    (event) => {
      events.push(event);
    },
    new AbortController().signal,
  );
  assert.deepEqual(events, [first, last]);
});

test("SSE accepts multiline JSON data and ignores SSE metadata", async () => {
  const events: TutorStreamEvent[] = [];
  const stream =
    'event: response\nid: 42\ndata: {"type":"done",\ndata: "text":"ok","citations":[]}\n\n';
  await readTutorStream(
    response(stream),
    (event) => {
      events.push(event);
    },
    new AbortController().signal,
  );
  assert.deepEqual(events, [done("ok")]);
});

test("SSE requires a terminal done event instead of accepting partial success", async () => {
  await assert.rejects(
    readTutorStream(
      response(encode({ type: "delta", text: "partial" })),
      () => undefined,
      new AbortController().signal,
    ),
    /before the tutor finished/,
  );
});

test("SSE rejects malformed event JSON and wrong event shapes", async () => {
  await assert.rejects(
    readTutorStream(
      response("data: {bad}\n\n"),
      () => undefined,
      new AbortController().signal,
    ),
    /unreadable/,
  );
  await assert.rejects(
    readTutorStream(
      response('data: {"type":"done","text":"ok","citations":[{}]}\n\n'),
      () => undefined,
      new AbortController().signal,
    ),
    /unexpected/,
  );
});

test("SSE returns server errors with retryability intact", async () => {
  await assert.rejects(
    readTutorStream(
      response(
        encode({
          type: "error",
          message: "Please wait a minute.",
          retryable: true,
        }),
      ),
      () => undefined,
      new AbortController().signal,
    ),
    (error: unknown) =>
      error instanceof TutorClientError &&
      error.message === "Please wait a minute." &&
      error.retryable,
  );
});

test("HTTP errors show a safe useful message and preserve nonretryable errors", async () => {
  const error = Response.json(
    { error: "Tutor setup is incomplete.", retryable: false },
    { status: 503 },
  );
  await assert.rejects(
    readTutorStream(error, () => undefined, new AbortController().signal),
    (value: unknown) =>
      value instanceof TutorClientError &&
      !value.retryable &&
      value.message === "Tutor setup is incomplete.",
  );
  await assert.rejects(
    readTutorStream(
      new Response("<h1>gateway</h1>", { status: 429 }),
      () => undefined,
      new AbortController().signal,
    ),
    /Wait a minute/,
  );
});

test("non-stream responses are rejected, not accidentally rendered as tutor output", async () => {
  await assert.rejects(
    readTutorStream(
      Response.json({ message: "wrong endpoint" }),
      () => undefined,
      new AbortController().signal,
    ),
    /connection is unavailable/,
  );
});

test("aborting a pending stream cancels its reader promptly", async () => {
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    cancel() {
      cancelled = true;
    },
  });
  const abort = new AbortController();
  const reading = readTutorStream(
    new Response(stream, { headers: { "content-type": "text/event-stream" } }),
    () => undefined,
    abort.signal,
  );
  abort.abort();
  await assert.rejects(
    reading,
    (error: unknown) =>
      error instanceof DOMException && error.name === "AbortError",
  );
  assert.equal(cancelled, true);
});

test("oversized model responses are bounded before rendering", async () => {
  await assert.rejects(
    readTutorStream(
      response(encode(done("x".repeat(TUTOR_LIMITS.responseChars + 1)))),
      () => undefined,
      new AbortController().signal,
    ),
    /too long/,
  );
  const chunks = Array.from(
    { length: 81 },
    () => "data: " + "x".repeat(2000) + "\n",
  ).join("");
  await assert.rejects(
    readTutorStream(
      response(chunks),
      () => undefined,
      new AbortController().signal,
    ),
    /too large/,
  );
});

test("citation markers become inline links and a deduplicated source list", () => {
  const text = "Use Array.map. citeturn0search0";
  const url =
    "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/map";
  const output = formatTutorCitations(text, [
    {
      url,
      title: "Array.map() — MDN",
      startIndex: 15,
      endIndex: text.length - 1,
    },
    { url, title: "Duplicate", startIndex: 15, endIndex: text.length },
  ]);
  assert.ok(output.includes(` [1](${url})`));
  assert.ok(!output.includes("turn0search0"));
  assert.equal(output.match(/- \[1\./g)?.length, 1);
  assert.ok(output.includes("Use Array.map."));
});

test("invalid citation indices retain a source without corrupting explanation text", () => {
  const output = formatTutorCitations("Explanation 👋", [
    {
      url: "https://typescriptlang.org/docs/",
      title: "TypeScript docs",
      startIndex: -1,
      endIndex: 999,
    },
  ]);
  assert.ok(output.startsWith("Explanation 👋\n\n"));
  assert.ok(output.includes("**Sources**"));
});

test("unsafe citation URLs and Markdown label injection are rejected or escaped", () => {
  const output = formatTutorCitations("Helpful", [
    { url: "javascript:alert(1)", title: "bad", startIndex: 0, endIndex: 7 },
    {
      url: "https://example.com/a(b)",
      title: "[bad](javascript:alert(1))\n<img src=x>",
      startIndex: 0,
      endIndex: 7,
    },
  ]);
  assert.ok(!output.includes("[bad](javascript"));
  assert.ok(output.includes("https://example.com/a%28b%29"));
  assert.equal(
    safeResourceUrl("data:text/html,<script>alert(1)</script>"),
    null,
  );
  assert.equal(safeResourceUrl("https://user:password@example.com/"), null);
  assert.equal(safeResourceUrl("/relative"), null);
});

test("Markdown disables raw HTML, event handlers, and direct or reference image fetches", () => {
  const html = renderTutorMarkdown(
    '<img src=x onerror="alert(1)">\n\n![tracking](https://evil.example/image)\n\n![tracking][x]\n\n[x]: https://evil.example/image',
  );
  assert.ok(!html.includes("<img"));
  assert.ok(html.includes("&lt;img"));
  assert.ok(!html.includes('src="https://evil.example'));
});

test("Markdown blocks malicious and encoded link schemes while safe docs have opener protection", () => {
  const html = renderTutorMarkdown(
    "[bad](javascript:alert(1)) [encoded](javascript&#58;alert(1)) [data](data:text/html,hi) [docs](https://developer.mozilla.org/)",
  );
  assert.ok(!/href="(?:javascript|data):/i.test(html));
  assert.ok(
    html.includes(
      'href="https://developer.mozilla.org/" target="_blank" rel="noopener noreferrer"',
    ),
  );
});

test("Markdown preserves code examples and escapes code resembling HTML", () => {
  const html = renderTutorMarkdown(
    '```ts\nconst markup = "<script>bad</script>";\nconst image = "![example](url)";\n```',
  );
  assert.ok(html.includes("<pre>"));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(html.includes("![example](url)"));
});

test("history is isolated by exercise and language and handles unavailable storage", () => {
  const history = new TutorHistory(null);
  const key = TutorHistory.key(context);
  const question: TutorMessage[] = [{ role: "user", text: "Help with modulo" }];
  history.write(key, question);
  question[0]!.text = "changed externally";
  assert.deepEqual(history.read(key), [
    { role: "user", text: "Help with modulo" },
  ]);
  assert.deepEqual(
    history.read(TutorHistory.key({ ...context, language: "js" })),
    [],
  );
  assert.deepEqual(
    history.read(TutorHistory.key({ ...context, exerciseId: "binary-search" })),
    [],
  );
  assert.equal(history.persistent, false);
});

test("history ignores corrupt data, handles storage quota errors, and keeps the tab usable", () => {
  const history = new TutorHistory({
    getItem: () => "invalid",
    setItem: () => {
      throw new Error("QuotaExceededError");
    },
  });
  assert.deepEqual(history.read("fizzbuzz.ts"), []);
  history.write("fizzbuzz.ts", [{ role: "user", text: "A new question" }]);
  assert.equal(history.read("fizzbuzz.ts")[0]?.text, "A new question");
  assert.equal(history.persistent, false);
});


test("editor snapshots persist per exercise/language, survive reload and keep defensive copies", () => {
  const db = new Map<string, string>();
  const storage = {
    getItem: (key: string): string | null => db.get(key) ?? null,
    setItem: (key: string, value: string): void => { db.set(key, value); },
  };
  const first = new TutorHistory(storage);
  const tsKey = TutorHistory.key(context);
  const jsKey = TutorHistory.key({ ...context, language: "js" });
  first.recordRevision(tsKey, "Before changing loop?", "for (let i = 0; i <= half; i++) {}");
  first.recordRevision(tsKey, "How about now?", "for (let i = 0; i < half; i++) {}");
  first.recordRevision(jsKey, "Separate JS question", "let js = true;");
  const revisions = first.readRevisions(tsKey);
  assert.equal(revisions.length, 2);
  revisions[0]!.source = "external modification";
  assert.match(first.readRevisions(tsKey)[0]!.source, /<= half/);
  const restored = new TutorHistory(storage);
  assert.deepEqual(restored.readRevisions(tsKey), first.readRevisions(tsKey));
  assert.deepEqual(restored.readRevisions(jsKey), [
    { question: "Separate JS question", source: "let js = true;" },
  ]);
  assert.deepEqual(restored.readRevisions("another.ts"), []);
  restored.clearRevisions(tsKey);
  assert.deepEqual(new TutorHistory(storage).readRevisions(tsKey), []);
  assert.equal(new TutorHistory(storage).readRevisions(jsKey).length, 1);
});

test("revision snapshots are bounded, tolerate corrupt storage and remain usable without storage", () => {
  const history = new TutorHistory(null);
  for (let i = 0; i < 10; i++) history.recordRevision("fizzbuzz.ts", "Question " + i, "source " + i);
  assert.equal(history.readRevisions("fizzbuzz.ts").length, TUTOR_LIMITS.storedRevisions);
  assert.equal(history.readRevisions("fizzbuzz.ts")[0]?.question, "Question 6");
  const bad = new TutorHistory({
    getItem: () => '[{"question":"bad","source":4},{"question":"good","source":"ok"}]',
    setItem: () => { throw new Error("Storage blocked"); },
  });
  assert.deepEqual(bad.readRevisions("fizzbuzz.ts"), [{ question: "good", source: "ok" }]);
  bad.recordRevision("fizzbuzz.ts", "another", "source");
  assert.equal(bad.persistent, false);
  assert.equal(bad.readRevisions("fizzbuzz.ts").length, 2);
  bad.clearRevisions("fizzbuzz.ts");
  assert.deepEqual(bad.readRevisions("fizzbuzz.ts"), []);
});

test("new tutor requests include only bounded previous source snapshots without mutating history", () => {
  const revisions = Array.from({ length: 6 }, (_, i) => ({
    question: "review " + i,
    source: "const n = " + i + ";",
  }));
  const request = makeTutorRequest(context, [{ role: "user", text: "How about now?" }], revisions);
  assert.deepEqual(request.revisions, revisions.slice(-TUTOR_LIMITS.revisionMessages));
  assert.deepEqual(request.messages, [{ role: "user", text: "How about now?" }]);
  request.revisions![0]!.source = "changed";
  assert.equal(revisions[3]!.source, "const n = 3;");
  assert.equal(makeTutorRequest(context, [{ role: "user", text: "First question" }]).revisions, undefined);
});

test("history obeys total and per-message limits and starts at a user turn", () => {
  const history: TutorMessage[] = Array.from({ length: 30 }, (_, index) => ({
    role: index % 2 === 0 ? "user" : "assistant",
    text: `${index}:` + "x".repeat(3000),
  }));
  const bounded = boundTutorHistory(history);
  assert.equal(bounded[0]?.role, "user");
  assert.ok(bounded.length <= TUTOR_LIMITS.historyMessages);
  assert.ok(
    bounded.reduce((total, message) => total + message.text.length, 0) <=
      TUTOR_LIMITS.historyChars,
  );
  assert.equal(bounded.at(-1)?.text, history.at(-1)?.text);
});

test("request snapshots copy context, retain previous run source, and exclude display metadata", () => {
  const run = {
    exerciseId: "fizzbuzz",
    language: "ts" as const,
    source: "old draft",
    mode: "tests" as const,
    status: "completed" as const,
    output: "failed\n".repeat(3000),
    passed: 0,
    total: 3,
  };
  const request = makeTutorRequest({ ...context, latestRun: run }, [
    { role: "user", text: "What went wrong?" },
  ]);
  assert.equal(request.latestRun?.source, "old draft");
  assert.equal(request.latestRun?.output.length, TUTOR_LIMITS.runOutputChars);
  assert.ok(!("exerciseTitle" in request));
  assert.ok(request.latestRun !== run);
});

test("oversized current draft and question are rejected instead of silently truncating intent", () => {
  assert.throws(
    () =>
      makeTutorRequest(
        { ...context, source: "x".repeat(TUTOR_LIMITS.sourceChars + 1) },
        [{ role: "user", text: "Help" }],
      ),
    /draft is too large/,
  );
  assert.throws(
    () =>
      makeTutorRequest(context, [
        { role: "user", text: "x".repeat(TUTOR_LIMITS.messageChars + 1) },
      ]),
    /8,000/,
  );
});
