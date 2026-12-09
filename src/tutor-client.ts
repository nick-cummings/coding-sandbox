import {
  TUTOR_LIMITS,
  type TutorCitation,
  type TutorContext,
  type TutorMessage,
  type TutorRequest,
  type TutorRevision,
  type TutorStreamEvent,
} from "./tutor-types";

export class TutorClientError extends Error {
  constructor(
    message: string,
    readonly retryable = true,
  ) {
    super(message);
    this.name = "TutorClientError";
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function citation(value: unknown): value is TutorCitation {
  return (
    record(value) &&
    typeof value.url === "string" &&
    typeof value.title === "string" &&
    Number.isInteger(value.startIndex) &&
    Number.isInteger(value.endIndex)
  );
}

function parseEvent(raw: string): TutorStreamEvent {
  let event: unknown;
  try {
    event = JSON.parse(raw);
  } catch {
    throw new TutorClientError(
      "The tutor returned an unreadable response. Please retry.",
    );
  }
  if (!record(event))
    throw new TutorClientError(
      "The tutor returned an unexpected response. Please retry.",
    );
  if (
    (event.type === "delta" || event.type === "status") &&
    typeof event.text === "string"
  ) {
    return { type: event.type, text: event.text };
  }
  if (
    event.type === "done" &&
    typeof event.text === "string" &&
    Array.isArray(event.citations) &&
    event.citations.every(citation)
  ) {
    return { type: "done", text: event.text, citations: event.citations };
  }
  if (
    event.type === "error" &&
    typeof event.message === "string" &&
    typeof event.retryable === "boolean"
  ) {
    return {
      type: "error",
      message: event.message,
      retryable: event.retryable,
    };
  }
  throw new TutorClientError(
    "The tutor returned an unexpected response. Please retry.",
  );
}

export async function readTutorStream(
  response: Response,
  onEvent: (event: TutorStreamEvent) => void | Promise<void>,
  signal: AbortSignal,
): Promise<void> {
  if (!response.ok) {
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      /* Some gateways return HTML errors. */
    }
    const message =
      record(body) && typeof body.error === "string"
        ? body.error
        : response.status === 429
          ? "The tutor is busy. Wait a minute, then try again."
          : "The tutor could not respond. Please try again.";
    const retryable =
      record(body) && typeof body.retryable === "boolean"
        ? body.retryable
        : response.status >= 429;
    throw new TutorClientError(message, retryable);
  }
  if (
    !response.headers.get("content-type")?.includes("text/event-stream") ||
    !response.body
  ) {
    throw new TutorClientError(
      "The tutor connection is unavailable. Please retry.",
    );
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let data: string[] = [];
  let eventChars = 0;
  let complete = false;
  let receivedChars = 0;
  const abort = (): void => {
    void reader.cancel().catch(() => undefined);
  };
  signal.addEventListener("abort", abort, { once: true });
  async function dispatch(): Promise<void> {
    if (data.length === 0) return;
    const event = parseEvent(data.join("\n"));
    data = [];
    eventChars = 0;
    if (event.type === "error")
      throw new TutorClientError(event.message, event.retryable);
    if (event.type === "delta") receivedChars += event.text.length;
    if (
      receivedChars > TUTOR_LIMITS.responseChars ||
      (event.type === "done" && event.text.length > TUTOR_LIMITS.responseChars)
    ) {
      throw new TutorClientError(
        "The tutor response was too long. Try asking a more focused question.",
      );
    }
    await onEvent(event);
    if (event.type === "done") complete = true;
  }
  try {
    signal.throwIfAborted();
    while (!complete) {
      const chunk = await reader.read();
      signal.throwIfAborted();
      buffer += decoder.decode(chunk.value, { stream: !chunk.done });
      if (buffer.length > 160_000)
        throw new TutorClientError(
          "The tutor response was too large. Please retry.",
        );
      let lineEnd = buffer.indexOf("\n");
      while (lineEnd !== -1 && !complete) {
        const line = buffer.slice(0, lineEnd).replace(/\r$/, "");
        buffer = buffer.slice(lineEnd + 1);
        if (line === "") await dispatch();
        else if (line.startsWith("data:")) {
          eventChars += line.length;
          if (eventChars > 160_000)
            throw new TutorClientError(
              "The tutor response was too large. Please retry.",
            );
          data.push(line.slice(5).replace(/^ /, ""));
        }
        lineEnd = buffer.indexOf("\n");
      }
      if (chunk.done) break;
    }
    if (!complete)
      throw new TutorClientError(
        "The connection ended before the tutor finished. Please retry.",
      );
  } finally {
    signal.removeEventListener("abort", abort);
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export function safeResourceUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      url.username ||
      url.password
    )
      return null;
    return url.href.replace(/\(/g, "%28").replace(/\)/g, "%29");
  } catch {
    return null;
  }
}

const rawCitations = /\uE200cite\uE202[^\uE201]*\uE201/g;
function label(value: string): string {
  return (
    value
      .replace(/[\r\n]+/g, " ")
      .replace(/[\\\[\]*_`<>]/g, "")
      .slice(0, 180) || "Documentation"
  );
}

export function formatTutorCitations(
  text: string,
  citations: readonly TutorCitation[],
): string {
  const sources = new Map<string, { title: string; index: number }>();
  const inserts: { at: number; value: string }[] = [];
  const markers = [...text.matchAll(rawCitations)].map((match) => ({
    start: match.index,
    end: match.index + match[0].length,
  }));
  for (const item of citations) {
    const url = safeResourceUrl(item.url);
    if (!url) continue;
    let source = sources.get(url);
    if (!source) {
      source = { title: label(item.title), index: sources.size + 1 };
      sources.set(url, source);
    }
    if (
      item.endIndex >= 0 &&
      item.endIndex <= text.length &&
      item.startIndex >= 0 &&
      item.startIndex <= item.endIndex
    ) {
      const marker = markers.find(
        (range) => item.endIndex >= range.start && item.endIndex < range.end,
      );
      inserts.push({
        at: marker?.end ?? item.endIndex,
        value: ` [${source.index}](${url})`,
      });
    }
  }
  let formatted = text;
  for (const insert of inserts.sort((a, b) => b.at - a.at)) {
    formatted =
      formatted.slice(0, insert.at) + insert.value + formatted.slice(insert.at);
  }
  formatted = formatted.replace(rawCitations, "");
  if (sources.size > 0) {
    formatted +=
      "\n\n**Sources**\n" +
      [...sources]
        .map(([url, source]) => `- [${source.index}. ${source.title}](${url})`)
        .join("\n");
  }
  return formatted;
}

export function boundTutorHistory(
  messages: readonly TutorMessage[],
): TutorMessage[] {
  const bounded: TutorMessage[] = [];
  let remaining: number = TUTOR_LIMITS.historyChars;
  for (const message of messages
    .slice(-TUTOR_LIMITS.historyMessages)
    .reverse()) {
    const text = message.text.slice(0, TUTOR_LIMITS.messageChars);
    if (text.length > remaining) break;
    bounded.unshift({ role: message.role, text });
    remaining -= text.length;
  }
  while (bounded[0]?.role === "assistant") bounded.shift();
  return bounded;
}

export function makeTutorRequest(
  context: TutorContext,
  messages: readonly TutorMessage[],
  revisions: readonly TutorRevision[] = [],
): TutorRequest {
  const latest = messages.at(-1);
  if (
    latest?.role === "user" &&
    latest.text.length > TUTOR_LIMITS.messageChars
  ) {
    throw new TutorClientError(
      "Keep your question under 8,000 characters.",
      false,
    );
  }
  if (context.source.length > TUTOR_LIMITS.sourceChars) {
    throw new TutorClientError(
      `Your draft is too large for the tutor. Keep it under ${TUTOR_LIMITS.sourceChars.toLocaleString()} characters.`,
      false,
    );
  }
  return {
    exerciseId: context.exerciseId,
    language: context.language,
    source: context.source,
    latestRun:
      context.latestRun &&
      context.latestRun.source.length <= TUTOR_LIMITS.sourceChars
        ? {
            ...context.latestRun,
            output: context.latestRun.output.slice(
              0,
              TUTOR_LIMITS.runOutputChars,
            ),
          }
        : null,
    messages: boundTutorHistory(messages),
    ...(revisions.length
      ? {
          revisions: revisions.slice(-TUTOR_LIMITS.revisionMessages).map((entry) => ({
            question: entry.question.slice(0, TUTOR_LIMITS.revisionQuestionChars),
            source: entry.source,
          })),
        }
      : {}),
  };
}

interface TutorStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export class TutorHistory {
  private readonly memory = new Map<string, TutorMessage[]>();
  private readonly revisionMemory = new Map<string, TutorRevision[]>();
  persistent = true;
  constructor(private readonly storage: TutorStorage | null) {
    this.persistent = storage !== null;
  }
  static key(context: Pick<TutorContext, "exerciseId" | "language">): string {
    return `${context.exerciseId}.${context.language}`;
  }
  read(key: string): TutorMessage[] {
    const cached = this.memory.get(key);
    if (cached) return cached.map((item) => ({ ...item }));
    try {
      const value: unknown = JSON.parse(
        this.storage?.getItem(`interview-code.tutor.v1.${key}`) ?? "[]",
      );
      if (!Array.isArray(value)) return [];
      const messages = boundTutorHistory(
        value.filter(
          (item): item is TutorMessage =>
            record(item) &&
            (item.role === "user" || item.role === "assistant") &&
            typeof item.text === "string",
        ),
      );
      this.memory.set(key, messages);
      return messages.map((item) => ({ ...item }));
    } catch {
      this.persistent = false;
      return [];
    }
  }
  write(key: string, messages: readonly TutorMessage[]): void {
    const bounded = boundTutorHistory(messages);
    this.memory.set(key, bounded);
    try {
      this.storage?.setItem(
        `interview-code.tutor.v1.${key}`,
        JSON.stringify(bounded),
      );
    } catch {
      this.persistent = false;
    }
  }
  readRevisions(key: string): TutorRevision[] {
    const cached = this.revisionMemory.get(key);
    if (cached) return cached.map((revision) => ({ ...revision }));
    try {
      const value: unknown = JSON.parse(
        this.storage?.getItem(`interview-code.tutor.v1.${key}.revisions`) ?? "[]",
      );
      const valid: TutorRevision[] = Array.isArray(value)
        ? value.filter(
            (item): item is TutorRevision =>
              record(item) &&
              typeof item.question === "string" &&
              item.question.length <= TUTOR_LIMITS.revisionQuestionChars &&
              typeof item.source === "string" &&
              item.source.length <= TUTOR_LIMITS.sourceChars,
          ).slice(-TUTOR_LIMITS.storedRevisions)
        : [];
      this.revisionMemory.set(key, valid);
      return valid.map((revision) => ({ ...revision }));
    } catch {
      this.persistent = false;
      return [];
    }
  }
  recordRevision(key: string, question: string, source: string): void {
    if (source.length > TUTOR_LIMITS.sourceChars) return;
    const next = [
      ...this.readRevisions(key),
      {
        question: question.slice(0, TUTOR_LIMITS.revisionQuestionChars),
        source,
      },
    ].slice(-TUTOR_LIMITS.storedRevisions);
    this.revisionMemory.set(key, next);
    try {
      this.storage?.setItem(
        `interview-code.tutor.v1.${key}.revisions`,
        JSON.stringify(next),
      );
    } catch {
      this.persistent = false;
    }
  }
  clearRevisions(key: string): void {
    this.revisionMemory.set(key, []);
    try {
      this.storage?.setItem(`interview-code.tutor.v1.${key}.revisions`, "[]");
    } catch {
      this.persistent = false;
    }
  }
}
