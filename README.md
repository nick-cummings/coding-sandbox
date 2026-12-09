# Coding Sandbox

A single-page practice workspace for 15 JavaScript and TypeScript exercises, from FizzBuzz and binary search to retry backoff and a bounded promise pool. The exercise picker and arrow buttons switch problems. Each problem includes examples, starter code, a hint, a reference solution, and executable checks.

Type a dot after an array or object to see its properties and methods, or press **Ctrl + Space** to request suggestions at the cursor. Use the arrow keys to choose a suggestion and **Enter** or **Tab** to insert it. The editor uses TypeScript’s language service for both JavaScript and TypeScript drafts.

**Format** applies Prettier’s defaults to the current draft and can be undone with ⌘/Ctrl + Z. **Run code** (⌘/Ctrl + Enter) executes the editor contents. **Check tests** runs the exercise cases against the functions in the editor. The console shows output, errors, and the expected and received values for mismatches. Use **Show more** to expand a long console row. **Output limit reached** marks partial output. Drafts are saved independently for each exercise and language. Completion and theme preferences are stored in the same browser.

## Development

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

## Test and build

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The production build type-checks the application, tests, and config under strict TypeScript. Unit and integration tests cover the exercise catalog, solutions, compiler diagnostics, worker runtime, and async behavior. Browser tests use the built app and check every exercise in both languages alongside editing, navigation, persistence, cancellation, errors, and mobile layout. Set `BASE_URL` to an existing deployment to run the same suite against it.

## Execution model

TypeScript is checked in a compiler worker. Exercise code then runs in a disposable browser worker inside a sandboxed frame. It supports single-file scripts, standard JavaScript data structures, promises, timers, URL utilities, and console output. Stop interrupts execution, and the runner ends scripts that exceed six seconds of execution time. Node-specific APIs such as the filesystem, process, and npm imports are outside this browser runtime. Source code and progress stay on the device.

## Deployment

Vercel builds with `npm run build` and serves `dist` as a static Vite site.
