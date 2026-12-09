import { expect, test, type Page } from "@playwright/test";
import { exercises } from "../src/exercises";

const fizzBuzz = exercises.find((exercise) => exercise.id === "fizzbuzz");
if (!fizzBuzz) throw new Error("Missing FizzBuzz exercise");
const solution = fizzBuzz.solution;

function expectedFizzBuzz(count: number): string {
  const items = Array.from({ length: count }, (_, index) => {
    const n = index + 1;
    const label = (n % 3 === 0 ? "Fizz" : "") + (n % 5 === 0 ? "Buzz" : "");
    return JSON.stringify(label || String(n));
  });
  return "[" + items.join(", ") + "]";
}

async function runScript(page: Page, source: string): Promise<void> {
  const editor = page.getByRole("textbox", { name: "Code editor" });
  await editor.press("ControlOrMeta+a");
  await editor.press("Backspace");
  await page.keyboard.insertText(source);
  await page.getByRole("button", { name: "Run code" }).click();
  await expect(page.locator("#status")).toHaveText("Completed");
}

test("the console shows all 100 logged FizzBuzz entries inline", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("combobox", { name: "Editor language" })
    .selectOption("js");
  await runScript(page, solution.js + "\nconsole.log(fizzBuzz(100));");
  const output = page.getByRole("log");
  await expect(output.locator(".console-row").last()).toHaveText(
    expectedFizzBuzz(100),
  );
  await expect(output.getByRole("button")).toHaveCount(0);
});

test("a long TypeScript result expands completely and collapses to its original preview", async ({
  page,
}) => {
  await page.goto("/");
  await runScript(page, solution.ts + "\nfizzBuzz(10_000);");
  const row = page.getByRole("log").locator(".console-row").last();
  const more = row.getByRole("button", { name: "Show more" });
  await expect(more).toHaveAttribute("aria-expanded", "false");
  const preview = await row.innerText();
  const expected = expectedFizzBuzz(10_000);
  expect(preview.length).toBeLessThan(expected.length);

  await more.press("Enter");
  const less = row.getByRole("button", { name: "Show less" });
  await expect(less).toHaveAttribute("aria-expanded", "true");
  expect((await row.innerText()).includes(expected)).toBe(true);
  await less.press("Space");
  await expect(more).toHaveAttribute("aria-expanded", "false");
  expect(await row.innerText()).toBe(preview);
});

test("outputs exceeding the capture limit are marked and a new run clears the warning", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("combobox", { name: "Editor language" })
    .selectOption("js");
  await runScript(page, 'console.log("x".repeat(200_000));');
  const output = page.getByRole("log");
  await expect(output.getByText(/Output limit reached/i)).toBeVisible();
  await runScript(page, 'console.log("a literal …");');
  await expect(output).toHaveText("a literal …");
  await expect(output.getByRole("button")).toHaveCount(0);
  await page.getByRole("button", { name: "Clear console" }).click();
  await expect(output).not.toContainText("a literal …");
});
