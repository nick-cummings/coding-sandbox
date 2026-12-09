import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import type { IncomingMessage, ServerResponse } from "node:http";
import { loadEnv, type Plugin } from "vite";
import { createTutorHandler } from "../server/tutor";

/** Run the same endpoint locally; no server key is exposed to Vite's client. */
export function tutorApi(): Plugin {
  let apiKey: string | undefined;
  const handler = createTutorHandler({
    apiKey: () => process.env.OPENAI_API_KEY ?? apiKey,
  });
  async function respond(
    incoming: IncomingMessage,
    outgoing: ServerResponse,
  ): Promise<void> {
    const abort = new AbortController();
    const cancel = (): void => {
      if (!outgoing.writableFinished) abort.abort();
    };
    outgoing.once("close", cancel);
    incoming.once("aborted", cancel);
    try {
      const headers = new Headers();
      for (const [name, value] of Object.entries(incoming.headers)) {
        if (Array.isArray(value))
          for (const entry of value) headers.append(name, entry);
        else if (value !== undefined) headers.set(name, value);
      }
      const method = incoming.method ?? "GET";
      const init: RequestInit & { duplex: "half" } = {
        method,
        headers,
        signal: abort.signal,
        duplex: "half",
      };
      if (method !== "GET" && method !== "HEAD") {
        init.body = Readable.toWeb(incoming) as ReadableStream<Uint8Array>;
      }
      const request = new Request(
        new URL(
          incoming.url ?? "/api/tutor",
          "http://" + (incoming.headers.host ?? "localhost"),
        ),
        init,
      );
      const response = await handler(request);
      outgoing.statusCode = response.status;
      response.headers.forEach((value, name) =>
        outgoing.setHeader(name, value),
      );
      if (response.body) {
        await pipeline(
          Readable.fromWeb(response.body as NodeReadableStream<Uint8Array>),
          outgoing,
        );
      } else outgoing.end();
    } finally {
      outgoing.removeListener("close", cancel);
      incoming.removeListener("aborted", cancel);
    }
  }
  const middleware = (
    request: IncomingMessage,
    response: ServerResponse,
    next: () => void,
  ): void => {
    if (request.url?.split("?")[0] !== "/api/tutor") {
      next();
      return;
    }
    void respond(request, response).catch(() => {
      if (response.destroyed) return;
      if (response.headersSent) {
        response.end();
        return;
      }
      response.writeHead(500, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      response.end(
        JSON.stringify({
          error: "The tutor connection failed. Please try again.",
          retryable: true,
        }),
      );
    });
  };
  return {
    name: "coding-tutor-api",
    apply: "serve",
    configResolved(config) {
      apiKey = loadEnv(
        config.mode,
        config.envDir,
        "OPENAI_API_KEY",
      ).OPENAI_API_KEY;
    },
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
