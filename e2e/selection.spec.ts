import { expect, test, type Locator, type Page } from "@playwright/test";

// Sample a blank character so the screenshot measures the painted background,
// independent of syntax colors, text antialiasing, and the blinking caret.
async function spacePixel(page: Page, line: Locator, column: number) {
  const clip = await line.evaluate((element, index) => {
    const text = document
      .createTreeWalker(element, NodeFilter.SHOW_TEXT)
      .nextNode();
    if (text?.textContent?.[index] !== " ") throw new Error("Expected a space");
    const range = document.createRange();
    range.setStart(text, index);
    range.setEnd(text, index + 1);
    const rect = range.getBoundingClientRect();
    return {
      x: Math.floor(rect.x + rect.width / 2),
      y: Math.floor(rect.y + rect.height / 2),
      width: 1,
      height: 1,
    };
  }, column);
  return page.screenshot({ clip, scale: "css" });
}

async function expectPaintedSelection(
  page: Page,
  line: Locator,
): Promise<void> {
  const unselected = await spacePixel(page, line, 12);
  await expect
    .poll(
      async () => {
        const selected = await spacePixel(page, line, 4);
        return !selected.equals(unselected);
      },
      {
        message:
          "The selected space must be visibly different from the unselected space on the same line",
        timeout: 3000,
      },
    )
    .toBe(true);
}

for (const theme of ["light", "dark"] as const) {
  test(`selected text is visible on the cursor line in ${theme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    const editor = page.getByRole("textbox", { name: "Code editor" });
    const lines = editor.locator(".cm-line");
    const row = "//                marker";
    await editor.press("ControlOrMeta+a");
    await editor.press("Backspace");
    await page.keyboard.insertText(row + "\n" + row);
    await editor.press("Control+Home");
    for (let i = 0; i < 8; i++) await editor.press("Shift+ArrowRight");
    await expectPaintedSelection(page, lines.nth(0));

    // Extending to the same column on line two moves the selection endpoint there.
    await editor.press("Shift+ArrowDown");
    await expectPaintedSelection(page, lines.nth(1));
  });
}
