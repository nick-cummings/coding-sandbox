# Coding Sandbox

A single-page practice workspace for 17 JavaScript and TypeScript exercises: 15 algorithms/utilities plus two mini application-building projects. The exercise picker and arrow buttons switch problems. Each problem includes examples, starter code, a hint, a reference solution, and executable checks.

Type a dot after an array or object to see its properties and methods, or press **Ctrl + Space** to request suggestions at the cursor. Use the arrow keys to choose a suggestion and **Enter** or **Tab** to insert it. The editor uses TypeScript’s language service for both JavaScript and TypeScript drafts.

**Format** applies Prettier’s defaults to the current draft and can be undone with ⌘/Ctrl + Z. **Run code** (⌘/Ctrl + Enter) executes the editor contents. **Check tests** runs the exercise cases against the functions in the editor. The console shows output, errors, and the expected and received values for mismatches. Use **Show more** to expand a long console row. **Output limit reached** marks partial output. Drafts are saved independently for each exercise and language. Completion and theme preferences are stored in the same browser.

## Application-building interview practice

The exercise picker separates **Algorithms & utilities** from **Application building · 45-minute projects**. The two projects are:

- **Build an issue tracker service**: Model typed issues, validate create/update operations, expose a small in-memory API, filter/query state, and protect internal data from accidental mutation.
- **Build a site health monitor**: Implement an asynchronous service using an injected HTTP probe, normalize and de-duplicate URLs, handle failures independently, and produce a report and summary.

Both contain a starter API, sample requests, detailed acceptance criteria, deterministic checks for happy paths and edge cases, plus a reference implementation. They focus on application-core logic, not puzzles. Since the sandbox intentionally has no Node server, DOM, or outbound network, the status monitor uses a mockable injected probe and the tracker uses in-memory state. For a full-app rehearsal, implement the same API in VS Code, then add an HTTP route or tiny UI.

**Practice format:** Spend 5 minutes understanding the task, 5 minutes asking clarifying questions, 45 minutes implementing, and 5 minutes explaining tests, tradeoffs, and improvements. Try completing the first attempt without the AI tutor, matching the interview's no-AI rule. Potential clarifying questions include whether status 302 is healthy, how to handle duplicates/errors, and whether data survives restarts.

## Coding tutor

The chat button at the bottom right opens a tutor powered by **GPT-6 Luna**, with reasoning disabled. It starts with focused hints, explains concepts, and can search for relevant documentation with clickable citations. Ask explicitly for a complete solution when you want one.

The tutor receives the selected exercise, your current draft, recent messages in that conversation, and the latest run or test results when you send a message. Run results include the original source, so the tutor can distinguish results from an older draft. The server resolves the exercise from its own catalog and includes the stored hint and the reference solution for the selected language as private tutor context. The tutor uses that exact source when asked to explain or compare the reference, but follows the hint-first instruction and avoids volunteering the full solution.

Each exercise and language has its own conversation, saved in this browser. The tutor also saves a bounded set of editor snapshots when questions are sent (not at every keystroke), keeping each snapshot associated with its question. On a follow-up, the server includes recent prior drafts and a compact change summary so the tutor can distinguish code revisions from mistakes in its earlier analysis. New conversation clears both the current thread's messages and its revision snapshots. Older chats cannot automatically recover code versions from before this feature was installed. **New conversation** clears only the current one. **Stop response** cancels generation; minimizing keeps the conversation available. Switching exercises or languages cancels an active response and restores the appropriate history. The chat follows the workspace theme and fits smaller screens. The Run shortcut works only while the code editor has focus.

The UI uses Deep Chat, loaded on first open. The reusable `createTutor({ getContext, endpoint })` wrapper in `src/tutor.ts` keeps the app-specific context separate from the chat component. Tutor replies use a restricted Markdown renderer: raw HTML and external images are disabled, and documentation links use HTTP(S) URLs with isolated new tabs.

## Development

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

To use the tutor locally, copy `.env.example` to `.env.local` and set `OPENAI_API_KEY` to a key with GPT-6 Luna access. The Vite development and preview servers serve the same `/api/tutor` handler as production. Keep this variable server-side; never give it a `VITE_` prefix. Without a key the coding workspace still works, and the tutor displays a configuration message.

## Test and build

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The production build type-checks the application, server, tests, and config under strict TypeScript. Unit and integration tests cover the exercise catalog, solutions, compiler diagnostics, worker runtime, async behavior, tutor request validation, prompt context, stream handling, cancellation, errors, citations and history. A packaging regression test also compiles and loads the endpoint in plain Node ESM to verify production module resolution. Browser tests use the built app and check every exercise in both languages alongside editing, navigation, persistence, cancellation, errors, mobile layout and the tutor interaction flows. Automated tutor tests mock the provider, so they are deterministic and do not spend API credits. GitHub Actions additionally runs one real tutor response on main to confirm the production model can read the specific reference solution; this incurs a small OpenAI API charge per push. Set `BASE_URL` to an existing deployment to run the same browser suite against it; live model responses and web-search citations are verified separately.

## Execution model

TypeScript is checked in a compiler worker. Exercise code then runs in a disposable browser worker inside a sandboxed frame. It supports single-file scripts, standard JavaScript data structures, promises, timers, URL utilities, and console output. Stop interrupts execution, and the runner ends scripts that exceed six seconds of execution time. Node-specific APIs such as the filesystem, process, and npm imports are outside this browser runtime. Running code does not send it to a server. Sending a tutor message sends its context to the server and OpenAI. Tutor requests use `store: false`; the app keeps conversation history in browser storage, not a server database.

## Deployment

Vercel builds with `npm run build`, serves `dist`, and runs `api/tutor.ts` as a Node.js function. Configure `OPENAI_API_KEY` in the project's Production environment before deploying. No provider key is present in the browser bundle.

The endpoint uses the OpenAI Responses API with `model: "gpt-6-luna"`, `reasoning: { effort: "none" }`, optional `web_search`, a maximum of two tool calls, and a 1,600-token response limit. It streams typed SSE events to the client and converts search annotations into clickable source citations. Requests are validated and limited to 110 KB, drafts to 24,000 characters, recent conversation to 20 messages / 32,000 characters, and run output to 12,000 characters. Generation times out after 90 seconds; the function has a 120-second limit and supports cancellation.

Production rate limiting is configured in the Vercel project's Firewall for `POST /api/tutor`: 20 requests per minute per IP, with a 429 response when exceeded. Vercel tracks these counters per region. The handler also has a bounded, per-instance fallback limiter; it is supplemental and does not replace the platform rule. The endpoint is public, so these limits reduce abuse but are not a total spending cap. Provider usage limits remain configurable in the OpenAI project.
