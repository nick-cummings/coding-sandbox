import { expect, test, type Page } from "@playwright/test";

const editor = (page: Page) =>
  page.getByRole("textbox", { name: "Code editor" });
const suggestions = (page: Page) =>
  page.getByRole("listbox", { name: "Completions" });

async function replaceDraft(page: Page, source: string): Promise<void> {
  await editor(page).press("ControlOrMeta+a");
  await editor(page).press("Backspace");
  await page.keyboard.insertText(source);
}

test("typing an array member in a TypeScript chain suggests and inserts reverse", async ({
  page,
}) => {
  await page.goto("/");
  const suffix = '().join("")';
  await replaceDraft(page, 'const text = "abc";\nArray.from(text)' + suffix);
  for (let i = 0; i < suffix.length; i++)
    await page.keyboard.press("ArrowLeft");
  await editor(page).pressSequentially(".re");
  const reverse = suggestions(page).getByRole("option", { name: /^reverse\b/ });
  await expect(reverse).toBeVisible();
  await editor(page).pressSequentially("ver", { delay: 60 });
  await expect(reverse).toHaveAttribute("aria-selected", "true");
  await editor(page).press("Enter");
  await expect(editor(page).locator(".cm-line").last()).toHaveText(
    'Array.from(text).reverse().join("")',
  );
  await page.getByRole("button", { name: "Run code" }).click();
  await expect(page.getByRole("log")).toHaveText("cba");
});

test("inferred JavaScript properties and methods open on dot and on Ctrl+Space", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("combobox", { name: "Editor language" })
    .selectOption("js");
  await replaceDraft(
    page,
    'const card = { title: "Array practice", reset() { return 7; } };\ncard',
  );
  await editor(page).press(".");
  const list = suggestions(page);
  await expect(list.getByRole("option", { name: /^reset\b/ })).toBeVisible();
  const title = list.getByRole("option", { name: /^title\b/ });
  await expect(title).toBeVisible();
  await editor(page).press("Escape");
  await expect(list).toBeHidden();
  await editor(page).press("Control+Space");
  await expect(title).toBeVisible();
  await title.click();
  await expect(editor(page).locator(".cm-line").last()).toHaveText(
    "card.title",
  );
  await page.getByRole("button", { name: "Run code" }).click();
  await expect(page.getByRole("log")).toHaveText("Array practice");
});

test("switching drafts discards suggestions from the previous language and exercise", async ({
  page,
}) => {
  await page.goto("/");
  await replaceDraft(
    page,
    "declare const task: { buildLabel(): string };\ntask",
  );
  await editor(page).pressSequentially(".bui");
  const list = suggestions(page);
  const oldMethod = list.getByRole("option", { name: /^buildLabel\b/ });
  await expect(oldMethod).toBeVisible();

  await page
    .getByRole("combobox", { name: "Editor language" })
    .selectOption("js");
  await expect(list).toBeHidden();
  await replaceDraft(page, 'const task = { summary: "new" };\ntask');
  await editor(page).press(".");
  await expect(list.getByRole("option", { name: /^summary\b/ })).toBeVisible();
  await expect(oldMethod).toHaveCount(0);
  await page.getByRole("button", { name: "Next exercise" }).click();
  await expect(list).toBeHidden();
  await expect(editor(page)).not.toContainText('summary: "new"');
  await replaceDraft(
    page,
    "function nextExerciseHelper() { return 42; }\nnextEx",
  );
  await editor(page).press("Control+Space");
  await expect(
    list.getByRole("option", { name: /^nextExerciseHelper\b/ }),
  ).toBeVisible();
  await expect(oldMethod).toHaveCount(0);
  await editor(page).pressSequentially("erc", { delay: 60 });
  await editor(page).press("Tab");
  const lastLine = editor(page).locator(".cm-line").last();
  await expect(lastLine).toHaveText("nextExerciseHelper");
  await expect(list).toBeHidden();
  await editor(page).press("Home");
  await editor(page).press("Tab");
  await expect(lastLine).toHaveText(/^\s+nextExerciseHelper$/);
});
