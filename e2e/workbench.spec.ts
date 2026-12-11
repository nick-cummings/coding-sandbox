import { expect, test, type Page } from "@playwright/test";
import { exercises, type Language } from "../src/exercises";

async function openWorkspace(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.locator("#editor .cm-content")).toBeEditable();
}
async function typeScript(page: Page, source: string): Promise<void> {
  const editor = page.locator("#editor .cm-content");
  await editor.press("ControlOrMeta+a");
  await editor.press("Backspace");
  await page.keyboard.insertText(source);
}
const output = (page: Page) => page.locator("#console-output");

test("Format applies Prettier defaults in both languages, saves drafts and supports undo", async ({
  page,
}) => {
  await openWorkspace(page);
  const language = page.getByRole("combobox", { name: "Editor language" });
  const format = page.getByRole("button", { name: "Format", exact: true });
  const editor = page.locator("#editor .cm-content");
  const lines = editor.locator(".cm-line");
  const js = "const greet=(name)=>{return 'Hi, '+name}";
  const ts = "function label(value:number):string{return 'n='+value}";
  const formattedJs = [
    "const greet = (name) => {",
    '  return "Hi, " + name;',
    "};",
    "",
  ];
  const formattedTs = [
    "function label(value: number): string {",
    '  return "n=" + value;',
    "}",
    "",
  ];

  await language.selectOption("js");
  await typeScript(page, js);
  await format.click();
  await expect.poll(() => lines.allTextContents()).toEqual(formattedJs);
  await editor.press("ControlOrMeta+z");
  await expect.poll(() => lines.allTextContents()).toEqual([js]);
  await format.click();
  await expect.poll(() => lines.allTextContents()).toEqual(formattedJs);

  await language.selectOption("ts");
  await typeScript(page, ts);
  await format.click();
  await expect.poll(() => lines.allTextContents()).toEqual(formattedTs);
  await page.reload();
  await expect.poll(() => lines.allTextContents()).toEqual(formattedTs);
  await language.selectOption("js");
  await expect.poll(() => lines.allTextContents()).toEqual(formattedJs);
});

test("Format reports invalid syntax and keeps the original draft editable", async ({
  page,
}) => {
  await openWorkspace(page);
  const invalid = "const unfinished: string =";
  const format = page.getByRole("button", { name: "Format", exact: true });
  const lines = page.locator("#editor .cm-line");
  await typeScript(page, invalid);
  await format.click();
  await expect(page.locator("#format-status")).toBeVisible();
  await expect(page.locator("#format-status")).toContainText(
    /couldn.t format/i,
  );
  await expect.poll(() => lines.allTextContents()).toEqual([invalid]);
  await typeScript(page, invalid + "'fixed'");
  await format.click();
  await expect
    .poll(() => lines.allTextContents())
    .toEqual(['const unfinished: string = "fixed";', ""]);
});

test("a delayed Format cannot overwrite a different exercise's draft", async ({
  page,
}) => {
  await openWorkspace(page);
  const format = page.getByRole("button", { name: "Format", exact: true });
  const picker = page.locator("#exercise-select");
  const lines = page.locator("#editor .cm-line");
  const first = "const first=1";
  const second = "const second=2";
  await picker.selectOption("fizzbuzz");
  await typeScript(page, first);

  // Hold the on-demand formatter until the user has switched exercises.
  let releaseScripts = (): void => {};
  const scriptsMayLoad = new Promise<void>((resolve) => {
    releaseScripts = resolve;
  });
  const isScript = (url: URL): boolean => url.pathname.endsWith(".js");
  await page.route(isScript, async (route) => {
    await scriptsMayLoad;
    await route.continue();
  });
  const loading = page.waitForRequest((request) =>
    isScript(new URL(request.url())),
  );
  try {
    await format.click();
    await loading;
    await picker.selectOption("binary-search");
    await typeScript(page, second);
  } finally {
    releaseScripts();
  }
  // The stale operation has no visible success indicator. Let all of its
  // lazy imports settle before checking for edits to either draft.
  await page.waitForLoadState("networkidle");
  await expect.poll(() => lines.allTextContents()).toEqual([second]);
  await format.click();
  await expect
    .poll(() => lines.allTextContents())
    .toEqual(["const second = 2;", ""]);
  await picker.selectOption("fizzbuzz");
  await expect.poll(() => lines.allTextContents()).toEqual([first]);
});

test("exercise navigation, saved drafts, language choice and theme persist across reloads", async ({
  page,
}) => {
  await openWorkspace(page);
  const picker = page.locator("#exercise-select");
  await expect(picker.locator("option")).toHaveCount(17);
  await expect(page.locator("#language-select option")).toHaveCount(2);
  await picker.selectOption("fizzbuzz");
  await typeScript(page, "const savedTs: number = 11;");
  await page.locator("#language-select").selectOption("js");
  await typeScript(page, "let savedJs = 12;");
  await page.locator("#forward").click();
  await expect(picker).toHaveValue("reverse-string");
  await page.locator("#back").click();
  await expect(page.locator(".cm-content")).toContainText("savedJs");
  await page.locator("#language-select").selectOption("ts");
  await expect(page.locator(".cm-content")).toContainText("savedTs");
  const theme = await page.locator("html").getAttribute("data-theme");
  const expected = theme === "dark" ? "light" : "dark";
  await page.locator("#theme").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", expected);
  await page.reload();
  await expect(page.locator("#language-select")).toHaveValue("ts");
  await expect(page.locator(".cm-content")).toContainText("savedTs");
  await expect(page.locator("html")).toHaveAttribute("data-theme", expected);
  await picker.selectOption("binary-search");
  await expect(page.locator("#problem-title")).toContainText(/binary search/i);
  await page.locator("#hint-disclosure summary").click();
  await expect(page.locator("#hint")).toBeVisible();
  await page.locator("#solution-disclosure summary").click();
  await expect(page.locator("#solution")).toContainText("function");
});

test("strict TypeScript executes typed async code and JavaScript captures console and exceptions", async ({
  page,
}) => {
  await openWorkspace(page);
  await typeScript(
    page,
    'const values: number[] = [8, 2, 11];\nconsole.log("sorted", await Promise.resolve(values.sort((a,b) => a-b)));',
  );
  await page.locator(".cm-content").press("Control+Enter");
  await expect(output(page)).toContainText("sorted");
  await expect(output(page)).toContainText(/2[\s,]+8[\s,]+11/);
  await typeScript(
    page,
    'const size: number = "invalid";\nconsole.log("wrong-type-ran");',
  );
  await page.locator("#run").click();
  await expect(output(page)).toContainText(/TS2322/);
  await expect(output(page)).not.toContainText("wrong-type-ran");
  await page.locator("#language-select").selectOption("js");
  await typeScript(
    page,
    'console.warn("checkpoint");\nthrow new Error("bad input")',
  );
  await page.locator("#run").click();
  await expect(output(page)).toContainText("checkpoint");
  await expect(output(page)).toContainText("bad input");
  await page.locator("#clear").click();
  await expect(output(page)).not.toContainText("bad input");
});

test("standalone timer output, syntax errors, stop and timeout all leave the editor usable", async ({
  page,
}) => {
  await openWorkspace(page);
  await page.locator("#language-select").selectOption("js");
  await typeScript(
    page,
    'setTimeout(() => console.log("timer completed"), 10);',
  );
  await page.locator("#run").click();
  await expect(output(page)).toContainText("timer completed");
  await typeScript(page, "const broken = ;");
  await page.locator("#run").click();
  await expect(output(page)).toContainText(/expression|syntax|unexpected/i);
  await typeScript(page, "while (true) {}");
  await page.locator("#run").click();
  await page.locator("#stop").click();
  await expect(page.locator("#status")).toContainText(/stopped/i);
  await page.locator("#run").click();
  await expect(page.locator("#status")).toContainText(/time/i, {
    timeout: 30000,
  });
  await typeScript(page, 'console.info("recovered");');
  await page.locator("#run").click();
  await expect(output(page)).toContainText("recovered");
});

test("failed checks explain mismatches and all passing checks persist completion", async ({
  page,
}) => {
  await openWorkspace(page);
  const ex = exercises.find((item) => item.id === "binary-search");
  if (!ex) throw new Error("Missing binary search exercise");
  await page.locator("#exercise-select").selectOption(ex.id);
  await page.locator("#language-select").selectOption("js");
  await typeScript(page, "function binarySearch() { return -1; }");
  await page.locator("#check").click();
  await expect(output(page)).toContainText(/expected/i);
  await expect(page.locator("#progress-label")).toHaveText(/0\s*\/\s*17/);
  await typeScript(page, ex.solution.js);
  await page.locator("#check").click();
  await expect(page.locator("#progress-label")).toHaveText(/1\s*\/\s*17/);
  await page.reload();
  await expect(page.locator("#progress-label")).toHaveText(/1\s*\/\s*17/);
  await expect(page.locator("#exercise-select")).toHaveValue(ex.id);
});

for (const language of ["js", "ts"] as const satisfies readonly Language[]) {
  test(
    "all 17 " + language + " solutions pass every check through the UI",
    async ({ page }) => {
      test.setTimeout(240000);
      await openWorkspace(page);
      await page.locator("#language-select").selectOption(language);
      for (const ex of exercises) {
        await test.step(ex.title, async () => {
          await page.locator("#exercise-select").selectOption(ex.id);
          await typeScript(page, ex.solution[language]);
          await page.locator("#check").click();
          await expect(page.locator("#status")).toHaveText(
            new RegExp(
              ex.tests.length + "\\s*/\\s*" + ex.tests.length + "\\s+passed",
              "i",
            ),
          );
        });
      }
      await expect(page.locator("#progress-label")).toContainText(
        /17\s*\/\s*17/,
      );
    },
  );
}

test("application-building exercises occupy their own dropdown group", async ({ page }) => {
  await openWorkspace(page);
  const picker = page.locator("#exercise-select");
  const algorithms = picker.locator('optgroup[label="Algorithms & utilities"]');
  const projects = picker.locator('optgroup[label="Application building · 45-minute projects"]');
  await expect(algorithms.locator("option")).toHaveCount(15);
  await expect(projects.locator("option")).toHaveCount(2);
  await expect(projects.locator("option").first()).toHaveAttribute("value", "issue-tracker-service");
  await expect(projects.locator("option").last()).toHaveAttribute("value", "site-health-monitor");
  await picker.selectOption("issue-tracker-service");
  await expect(page.locator("#problem-title")).toHaveText("Build an issue tracker service");
  await expect(page.locator("#category")).toHaveText("Application building");
  await expect(page.locator("#position")).toHaveText("16 / 17");
  await picker.selectOption("site-health-monitor");
  await expect(page.locator("#problem-title")).toHaveText("Build a site health monitor");
  await expect(page.locator("#position")).toHaveText("17 / 17");
});

test("narrow screens keep navigation, editing, and output usable without page overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openWorkspace(page);
  await page.locator("#exercise-select").selectOption("bubble-sort");
  await expect(page.locator("#problem-title")).toContainText(/bubble sort/i);
  await page.locator("#language-select").selectOption("js");
  await typeScript(page, "console.log('mobile run')");
  await page.getByRole("button", { name: "Format", exact: true }).click();
  await expect(page.locator("#editor .cm-line").first()).toHaveText(
    'console.log("mobile run");',
  );
  await page.locator("#run").click();
  await expect(output(page)).toContainText("mobile run");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("switching exercises during an async run cancels the previous output", async ({
  page,
}) => {
  await openWorkspace(page);
  await page.locator("#language-select").selectOption("js");
  await typeScript(
    page,
    'console.log("old run started"); setTimeout(() => console.log("old run finished"), 2000);',
  );
  await page.locator("#run").click();
  await expect(output(page)).toContainText("old run started");
  await page.locator("#forward").click();
  await typeScript(
    page,
    'console.log("new exercise", typeof document, typeof process);',
  );
  await page.locator("#run").click();
  await expect(output(page)).toContainText("new exercise undefined undefined");
  await expect(output(page)).not.toContainText("old run");
  await expect(page.locator("#status")).toHaveText("Completed");
});
