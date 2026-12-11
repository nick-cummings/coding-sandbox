import "./styles.css";
import { basicSetup } from "codemirror";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { indentWithTab, isolateHistory } from "@codemirror/commands";
import { acceptCompletion } from "@codemirror/autocomplete";
import { javascript, javascriptLanguage } from "@codemirror/lang-javascript";
import { oneDark } from "@codemirror/theme-one-dark";
import { exercises, type Exercise, type Language } from "./exercises.ts";
import { formatCode } from "./format.ts";
import { editorCompletions } from "./editor-completions";
import { runCode, type RunnerEvent } from "./runner.ts";
import type { ConsoleEntry } from "./runner-types.ts";
import { createTutor } from "./tutor";
import {
  createRunSnapshot,
  tutorThreadKey,
  updateRunSnapshot,
} from "./tutor-context";
import type { TutorRunSnapshot } from "./tutor-types";

function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error("Missing interface element: " + id);
  return node as T;
}

const paths = {
  left: "M14 6l-6 6 6 6",
  right: "M10 6l6 6-6 6",
  down: "M6 9l6 6 6-6",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  book: "M12 6c-3-2-6-2-9-1v13c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v13",
  bulb: "M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-1 .9-1.6 1.7-1.7 2.4H9.7c-.1-.7-.7-1.5-1.7-2.4Z",
  code: "m8 7-5 5 5 5m8-10 5 5-5 5m-3-13-2 16",
  terminal: "m4 6 6 6-6 6m9 0h7",
  play: "m7 4 13 8-13 8Z",
  stop: "M5 5h14v14H5z",
  checklist: "m2 6 2 2 3-4m3 3h11M2 15l2 2 3-4m3 3h11",
  clear: "M3 7h18M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7",
  sun: "M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8Zm0-6v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19",
  moon: "M20.4 14A8.6 8.6 0 0 1 10 3.5 8.6 8.6 0 1 0 20.4 14Z",
  saved: "M5 4h11l3 3v13H5zM8 4v5h7V4m-7 12h8",
};
function icon(key: keyof typeof paths): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.7");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", paths[key]);
  svg.append(path);
  return svg;
}
document.querySelectorAll<HTMLElement>("[data-icon]").forEach((node) => {
  const key = node.dataset.icon as keyof typeof paths;
  node.append(icon(key));
});

const storagePrefix = "interview-code.";
const memory = new Map<string, string>();
let persistent = true;
function read(key: string): string | null {
  if (memory.has(key)) return memory.get(key) ?? null;
  try {
    return localStorage.getItem(storagePrefix + key);
  } catch {
    persistent = false;
    return null;
  }
}
function write(key: string, value: string): void {
  memory.set(key, value);
  try {
    localStorage.setItem(storagePrefix + key, value);
  } catch {
    persistent = false;
  }
}
function solvedIds(): Set<string> {
  try {
    const data: unknown = JSON.parse(read("solved") ?? "[]");
    return new Set(
      Array.isArray(data)
        ? data.filter(
            (id): id is string =>
              typeof id === "string" && exercises.some((ex) => ex.id === id),
          )
        : [],
    );
  } catch {
    return new Set();
  }
}
const solved = solvedIds();
const themeSlot = new Compartment();
const picker = element<HTMLSelectElement>("exercise-select");
const previous = element<HTMLButtonElement>("back");
const next = element<HTMLButtonElement>("forward");
const formatButton = element<HTMLButtonElement>("format");
const formatStatus = element("format-status");
const runButton = element<HTMLButtonElement>("run");
const checkButton = element<HTMLButtonElement>("check");
const stopButton = element<HTMLButtonElement>("stop");
const clearButton = element<HTMLButtonElement>("clear");
const output = element("console-output");
const status = element("status");
const themeButton = element<HTMLButtonElement>("theme");
const announcer = element("announcer");
const languageSelect = element<HTMLSelectElement>("language-select");
const saveLabel = element("save-status");
const saveText = document.createTextNode("");
saveLabel.append(icon("saved"), saveText);
const savedExercise = read("exercise");
let index = Math.max(
  0,
  exercises.findIndex((ex) => ex.id === savedExercise),
);
let language: Language = read("language") === "js" ? "js" : "ts";
let editor: EditorView;
let formatRevision = 0;
let generation = 0;
let running: ReturnType<typeof runCode> | undefined;
const latestRuns = new Map<string, TutorRunSnapshot>();
let activeRunKey: string | undefined;
let tutor: ReturnType<typeof createTutor> | undefined;

function current(): Exercise {
  const exercise = exercises[index];
  if (!exercise) throw new Error("No coding exercise available");
  return exercise;
}
function draftKey(): string {
  return "draft." + current().id + "." + language;
}
function saveDraft(): void {
  write(draftKey(), editor.state.doc.toString());
  saveText.textContent = persistent
    ? "Draft saved on this device"
    : "Draft kept in this tab";
}
function resetFormat(): void {
  formatRevision++;
  formatButton.disabled = false;
  formatStatus.textContent = "";
  delete formatStatus.dataset.kind;
}
async function formatDraft(): Promise<void> {
  const revision = formatRevision;
  const { doc, selection } = editor.state;
  editor.focus();
  formatButton.disabled = true;
  formatStatus.textContent = "Formatting…";
  delete formatStatus.dataset.kind;
  try {
    const source = doc.toString();
    const { formatted, cursorOffset } = await formatCode(
      source,
      language,
      selection.main.head,
    );
    if (revision !== formatRevision) return;
    if (formatted === source) {
      formatStatus.textContent = "Already formatted.";
      return;
    }
    editor.dispatch({
      changes: { from: 0, to: doc.length, insert: formatted },
      selection: { anchor: cursorOffset },
      annotations: isolateHistory.of("full"),
    });
    formatStatus.textContent = "Formatted with Prettier.";
  } catch (error: unknown) {
    if (revision !== formatRevision) return;
    const detail =
      error instanceof Error ? error.message.split("\n")[0] : String(error);
    formatStatus.textContent = "Couldn’t format this draft. " + detail;
    formatStatus.dataset.kind = "error";
  } finally {
    if (revision === formatRevision) formatButton.disabled = false;
  }
}
formatButton.onclick = () => void formatDraft();
function theme(): "dark" | "light" {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}
function showTheme(): void {
  const dark = theme() === "dark";
  document.documentElement.dataset.theme = theme();
  themeButton.replaceChildren(icon(dark ? "sun" : "moon"));
  themeButton.title = dark ? "Switch to light theme" : "Switch to dark theme";
  themeButton.setAttribute("aria-label", themeButton.title);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", dark ? "#111916" : "#f4f6f5");
}
themeButton.onclick = () => {
  document.documentElement.dataset.theme =
    theme() === "dark" ? "light" : "dark";
  write("theme", theme());
  showTheme();
  editor.dispatch({
    effects: themeSlot.reconfigure(theme() === "dark" ? oneDark : []),
  });
  tutor?.syncTheme();
};
function stateForExercise(): EditorState {
  return EditorState.create({
    doc: read(draftKey()) ?? current().starter[language],
    extensions: [
      basicSetup,
      keymap.of([{ key: "Tab", run: acceptCompletion }, indentWithTab]),
      javascript({ typescript: language === "ts" }),
      javascriptLanguage.data.of({ autocomplete: editorCompletions(language) }),
      themeSlot.of(theme() === "dark" ? oneDark : []),
      EditorView.contentAttributes.of({
        "aria-label": "Code editor",
        spellcheck: "false",
        autocapitalize: "off",
      }),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          resetFormat();
          saveDraft();
        }
      }),
    ],
  });
}
function prose(node: HTMLElement, text: string): void {
  node.replaceChildren();
  for (const [partIndex, part] of text.split("`").entries()) {
    if (partIndex % 2 === 0) node.append(document.createTextNode(part));
    else {
      const code = document.createElement("code");
      code.textContent = part;
      node.append(code);
    }
  }
}
function showExamples(exercise: Exercise): void {
  const container = element("examples");
  container.replaceChildren();
  element("example-section").hidden = exercise.examples.length === 0;
  for (const example of exercise.examples) {
    const box = document.createElement("div");
    box.className = "example";
    for (const [label, value] of [
      ["Input", example.input],
      ["Output", example.output],
    ] as const) {
      const row = document.createElement("div");
      const name = document.createElement("span");
      name.className = "example-label";
      name.textContent = label;
      const content = document.createElement("code");
      content.textContent = value;
      row.append(name, content);
      box.append(row);
    }
    container.append(box);
  }
}
function showProgress(): void {
  const total = exercises.length;
  element("progress-label").textContent =
    solved.size + " / " + total + " solved";
  element("progress-fill").style.width = (100 * solved.size) / total + "%";
  for (const [i, ex] of exercises.entries()) {
    const option = picker.options.item(i);
    if (option)
      option.textContent =
        i + 1 + ". " + ex.title + (solved.has(ex.id) ? " ✓" : "");
  }
}
function showLanguage(): void {
  resetFormat();
  languageSelect.value = language;
  element("file-name").textContent = "solution." + language;
  element("solution").textContent = current().solution[language];
  saveText.textContent =
    read(draftKey()) !== null
      ? persistent
        ? "Draft saved on this device"
        : "Draft kept in this tab"
      : persistent
        ? "Edits save on this device"
        : "Edits stay in this tab";
}
function showProblem(): void {
  const exercise = current();
  picker.value = exercise.id;
  previous.disabled = index === 0;
  next.disabled = index === exercises.length - 1;
  element("position").textContent =
    String(index + 1).padStart(2, "0") +
    " / " +
    String(exercises.length).padStart(2, "0");
  element("problem-title").textContent = exercise.title;
  element("difficulty").textContent = exercise.difficulty;
  element("category").textContent = exercise.category;
  prose(element("description"), exercise.description);
  prose(element("hint"), exercise.hint);
  prose(element("constraints"), exercise.constraints);
  element("constraint-section").hidden = exercise.constraints.length === 0;
  showExamples(exercise);
  element<HTMLDetailsElement>("hint-disclosure").open = false;
  element<HTMLDetailsElement>("solution-disclosure").open = false;
  showLanguage();
}

function emptyConsole(
  message = "Run your code or check the tests to see output here.",
): void {
  output.replaceChildren();
  const p = document.createElement("p");
  p.className = "empty";
  p.textContent = message;
  output.append(p);
  status.textContent = "";
  delete status.dataset.kind;
  clearButton.disabled = true;
}
function setBusy(busy: boolean): void {
  runButton.disabled = busy;
  checkButton.disabled = busy;
  stopButton.hidden = !busy;
  stopButton.disabled = !busy;
  clearButton.disabled = busy || output.querySelector(".empty") !== null;
}
function abandonRun(): void {
  const snapshot = activeRunKey ? latestRuns.get(activeRunKey) : undefined;
  if (snapshot && activeRunKey && snapshot.status === "running") {
    latestRuns.set(activeRunKey, { ...snapshot, status: "stopped" });
  }
  activeRunKey = undefined;
  generation++;
  running?.stop();
  running = undefined;
  setBusy(false);
  emptyConsole();
}
function goTo(nextIndex: number): void {
  if (nextIndex === index || !exercises[nextIndex]) return;
  abandonRun();
  index = nextIndex;
  write("exercise", current().id);
  editor.setState(stateForExercise());
  showProblem();
  tutor?.syncContext();
  announcer.textContent = "Exercise " + (index + 1) + ". " + current().title;
}
function switchLanguage(value: Language): void {
  if (value === language) return;
  abandonRun();
  language = value;
  write("language", value);
  editor.setState(stateForExercise());
  showLanguage();
  tutor?.syncContext();
  announcer.textContent =
    "Editing " + (value === "ts" ? "TypeScript" : "JavaScript");
}
previous.onclick = () => goTo(index - 1);
next.onclick = () => goTo(index + 1);
picker.onchange = () =>
  goTo(exercises.findIndex((ex) => ex.id === picker.value));
languageSelect.onchange = () =>
  switchLanguage(languageSelect.value === "js" ? "js" : "ts");
clearButton.onclick = () => emptyConsole();
stopButton.onclick = () => running?.stop();

function row(text: string, className = ""): HTMLDivElement {
  const item = document.createElement("div");
  item.className = "console-row " + className;
  item.textContent = text;
  output.append(item);
  return item;
}
function logRow(entry: ConsoleEntry, index: number): void {
  const item = row(entry.text, entry.level);
  const { expandedText } = entry;
  if (expandedText === undefined && !entry.truncated) return;

  const tools = document.createElement("div");
  tools.className = "console-row-controls";
  if (expandedText !== undefined) {
    const value = document.createElement("div");
    value.id = "console-value-" + index;
    value.textContent = entry.text;
    item.replaceChildren(value);

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.textContent = "Show more";
    toggle.setAttribute("aria-controls", value.id);
    toggle.setAttribute("aria-expanded", "false");
    toggle.onclick = () => {
      const expand = toggle.getAttribute("aria-expanded") === "false";
      value.textContent = expand ? expandedText : entry.text;
      toggle.setAttribute("aria-expanded", String(expand));
      toggle.textContent = expand ? "Show less" : "Show more";
    };
    tools.append(toggle);
  }
  if (entry.truncated) {
    const notice = document.createElement("span");
    notice.textContent = "Output limit reached";
    tools.append(notice);
  }
  item.prepend(tools);
}
function execute(checkTests: boolean): void {
  if (runButton.disabled) return;
  const exercise = current();
  const source = editor.state.doc.toString();
  const runLanguage = language;
  const runKey = tutorThreadKey(exercise.id, runLanguage);
  latestRuns.set(
    runKey,
    createRunSnapshot(
      exercise.id,
      runLanguage,
      source,
      checkTests,
      exercise.tests.length,
    ),
  );
  activeRunKey = runKey;
  const token = ++generation;
  let passed = 0,
    testsSeen = 0,
    logCount = 0;
  let finished = false;
  output.replaceChildren();
  status.textContent = checkTests ? "Checking tests…" : "Running…";
  delete status.dataset.kind;
  announcer.textContent = status.textContent;
  setBusy(true);

  function finish(result: "completed" | "stopped" | "timeout" | "error"): void {
    if (finished || token !== generation) return;
    finished = true;
    running = undefined;
    activeRunKey = undefined;
    const snapshot = latestRuns.get(runKey);
    if (snapshot) latestRuns.set(runKey, { ...snapshot, status: result });
    if (result === "completed" && checkTests) {
      const total = exercise.tests.length;
      const all = total > 0 && testsSeen === total && passed === total;
      status.textContent = passed + "/" + total + " passed";
      status.dataset.kind = all ? "pass" : "fail";
      if (all) {
        solved.add(exercise.id);
        write("solved", JSON.stringify([...solved]));
        showProgress();
      }
    } else {
      const messages = {
        completed: "Completed",
        stopped: "Stopped",
        timeout: "Timed out",
        error: "Error",
      };
      status.textContent = messages[result];
      if (result === "error" || result === "timeout")
        status.dataset.kind = "fail";
    }
    if (!output.hasChildNodes()) {
      const message = {
        completed: checkTests ? "No test results." : "No console output.",
        stopped: "Execution stopped.",
        timeout: "Execution reached the time limit.",
        error: "Execution failed.",
      }[result];
      row(message, "empty");
    }
    announcer.textContent = status.textContent;
    setBusy(false);
  }
  function receive(event: RunnerEvent): void {
    if (finished || token !== generation) return;
    const snapshot = latestRuns.get(runKey);
    if (snapshot) latestRuns.set(runKey, updateRunSnapshot(snapshot, event));
    if (event.type === "done") {
      finish(event.status);
      return;
    }
    if (event.type === "log") {
      if (logCount < 250) logRow(event, logCount);
      else if (logCount === 250)
        row("Further console messages hidden.", "warn");
      logCount++;
    } else if (event.type === "error") {
      row(event.text, "error");
    } else if (event.type === "test") {
      testsSeen++;
      if (event.passed) passed++;
      row(
        (event.passed ? "✓ " : "× ") + event.name,
        "test-heading " + (event.passed ? "test-pass" : "test-fail"),
      );
      if (event.detail && !event.passed) row(event.detail, "test-detail");
    }
  }
  try {
    const args = { source, language: runLanguage };
    const job = runCode(
      checkTests ? { ...args, tests: exercise.tests } : args,
      receive,
    );
    if (!finished) running = job;
    void job.done.catch((error: unknown) => {
      receive({ type: "error", text: String(error) });
      finish("error");
    });
  } catch (error) {
    receive({ type: "error", text: String(error) });
    finish("error");
  }
}
runButton.onclick = () => execute(false);
checkButton.onclick = () => execute(true);
document.addEventListener(
  "keydown",
  (event) => {
    if (
      event.key !== "Enter" ||
      (!event.metaKey && !event.ctrlKey) ||
      event.altKey ||
      event.isComposing ||
      !editor.hasFocus
    )
      return;
    event.preventDefault();
    if (!event.repeat) execute(false);
  },
  true,
);
const mac = /Mac|iPhone|iPad/.test(navigator.platform);
element("shortcut").textContent = mac ? "⌘ Enter" : "Ctrl Enter";
runButton.title = mac ? "Run code (Command+Enter)" : "Run code (Ctrl+Enter)";
runButton.setAttribute("aria-keyshortcuts", "Control+Enter Meta+Enter");

const algorithmsGroup = document.createElement("optgroup");
algorithmsGroup.label = "Algorithms & utilities";
const applicationsGroup = document.createElement("optgroup");
applicationsGroup.label = "Application building · 45-minute projects";
for (const exercise of exercises) {
  const option = document.createElement("option");
  option.value = exercise.id;
  (exercise.category === "Application building"
    ? applicationsGroup
    : algorithmsGroup
  ).append(option);
}
picker.append(algorithmsGroup, applicationsGroup);
showTheme();
showProgress();
showProblem();
emptyConsole();
editor = new EditorView({
  state: stateForExercise(),
  parent: element("editor"),
});
tutor = createTutor({
  getContext: () => ({
    exerciseId: current().id,
    exerciseTitle: current().title,
    language,
    source: editor.state.doc.toString(),
    latestRun: latestRuns.get(tutorThreadKey(current().id, language)) ?? null,
  }),
});
