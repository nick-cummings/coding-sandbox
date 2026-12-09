import { expect, test, type Page, type Route } from "@playwright/test";
import type { TutorRequest, TutorStreamEvent } from "../src/tutor-types";

const panel = (page: Page) =>
  page.getByRole("dialog", { name: "Coding tutor", exact: true });
const input = (page: Page) =>
  panel(page).getByRole("textbox", { name: "Message tutor", exact: true });
const stop = (page: Page) =>
  panel(page).getByRole("button", { name: "Stop response", exact: true });

async function openTutor(page: Page): Promise<void> {
  await page.locator("#tutor-launcher").click();
  await expect(panel(page)).toBeVisible();
  await expect(input(page)).toBeEditable();
}

async function ask(page: Page, text: string): Promise<void> {
  await input(page).fill(text);
  await input(page).press("Enter");
}

async function replaceDraft(page: Page, source: string): Promise<void> {
  const editor = page.getByRole("textbox", { name: "Code editor" });
  await editor.press("ControlOrMeta+a");
  await editor.press("Backspace");
  await page.keyboard.insertText(source);
}

function eventsBody(events: readonly TutorStreamEvent[]): string {
  return events
    .map((event) => "data: " + JSON.stringify(event) + "\n\n")
    .join("");
}

async function fulfillEvents(
  route: Route,
  events: readonly TutorStreamEvent[],
): Promise<void> {
  await route.fulfill({
    status: 200,
    contentType: "text/event-stream",
    headers: { "Cache-Control": "no-cache" },
    body: eventsBody(events),
  });
}

async function mockReplies(
  page: Page,
  reply: (request: TutorRequest) => string = () => "Try one small input first.",
): Promise<TutorRequest[]> {
  const requests: TutorRequest[] = [];
  await page.route("**/api/tutor", async (route) => {
    const request = route.request().postDataJSON() as TutorRequest;
    requests.push(request);
    const text = reply(request);
    await fulfillEvents(route, [
      { type: "delta", text },
      { type: "done", text, citations: [] },
    ]);
  });
  return requests;
}

interface StreamHarness {
  requests: TutorRequest[];
  aborted: number[];
  emit(index: number, event: TutorStreamEvent): void;
  finish(index: number): void;
}

/** Route.fulfill sends one buffered body. This transport fixture exercises
 * genuinely separate ReadableStream chunks and AbortSignal behavior. */
async function controlledStreams(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window);
    const controllers = new Map<
      number,
      ReadableStreamDefaultController<Uint8Array>
    >();
    const encoder = new TextEncoder();
    const harness: StreamHarness = {
      requests: [],
      aborted: [],
      emit(index, event) {
        controllers
          .get(index)
          ?.enqueue(encoder.encode("data: " + JSON.stringify(event) + "\n\n"));
      },
      finish(index) {
        controllers.get(index)?.close();
        controllers.delete(index);
      },
    };
    (window as unknown as { __tutorStream: StreamHarness }).__tutorStream =
      harness;
    window.fetch = async (resource, init) => {
      const url = new URL(
        resource instanceof Request ? resource.url : String(resource),
        location.href,
      );
      if (url.pathname !== "/api/tutor") return originalFetch(resource, init);
      const body =
        typeof init?.body === "string"
          ? init.body
          : resource instanceof Request
            ? await resource.text()
            : "{}";
      const request = JSON.parse(body) as TutorRequest;
      const index = harness.requests.push(request) - 1;
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controllers.set(index, controller);
        },
        cancel() {
          controllers.delete(index);
        },
      });
      const signal =
        init?.signal ??
        (resource instanceof Request ? resource.signal : undefined);
      signal?.addEventListener(
        "abort",
        () => {
          harness.aborted.push(index);
          controllers
            .get(index)
            ?.error(new DOMException("Aborted", "AbortError"));
          controllers.delete(index);
        },
        { once: true },
      );
      return new Response(stream, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
      });
    };
  });
}

async function emit(
  page: Page,
  index: number,
  event: TutorStreamEvent,
): Promise<void> {
  await page.evaluate(
    ({ index, event }) => {
      (
        window as unknown as { __tutorStream: StreamHarness }
      ).__tutorStream.emit(index, event);
    },
    { index, event },
  );
}

async function finishStream(
  page: Page,
  index: number,
  text: string,
): Promise<void> {
  await emit(page, index, { type: "done", text, citations: [] });
  await page.evaluate((index) => {
    (
      window as unknown as { __tutorStream: StreamHarness }
    ).__tutorStream.finish(index);
  }, index);
}

async function requestCount(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      (window as unknown as { __tutorStream: StreamHarness }).__tutorStream
        .requests.length,
  );
}

test("tutor launcher opens a keyboard-accessible panel and Escape restores focus", async ({
  page,
}) => {
  await page.goto("/");
  const launcher = page.getByRole("button", {
    name: "Open coding tutor",
    exact: true,
  });
  await expect(launcher).toBeVisible();
  await expect(panel(page)).toBeHidden();
  await launcher.focus();
  await launcher.press("Enter");
  await expect(panel(page)).toBeVisible();
  await expect(input(page)).toBeFocused();
  await expect(panel(page)).toContainText("FizzBuzz");
  await input(page).press("Escape");
  await expect(panel(page)).toBeHidden();
  await expect(launcher).toBeFocused();
  await openTutor(page);
  await panel(page)
    .getByRole("button", { name: "Minimize tutor", exact: true })
    .click();
  await expect(panel(page)).toBeHidden();
  await expect(launcher).toBeFocused();
});

test("each request captures the current draft and preserves the source of a previous run", async ({
  page,
}) => {
  const requests = await mockReplies(page);
  await page.goto("/");
  const ranSource =
    'const count: number = 3;\nconsole.log("run-version-one", count);';
  const editedSource =
    'const count: number = 4;\nconsole.log("edited-version-two", count);';
  await replaceDraft(page, ranSource);
  await page.getByRole("button", { name: "Run code", exact: true }).click();
  await expect(page.locator("#status")).toHaveText("Completed");
  await replaceDraft(page, editedSource);
  await openTutor(page);
  await ask(page, "Help me understand this draft.");
  await expect(panel(page)).toContainText("Try one small input first.");
  expect(requests).toHaveLength(1);
  const request = requests[0];
  expect(request).toBeDefined();
  expect(Object.keys(request ?? {}).sort()).toEqual(
    ["exerciseId", "language", "source", "latestRun", "messages"].sort(),
  );
  expect(request).toMatchObject({
    exerciseId: "fizzbuzz",
    language: "ts",
    source: editedSource,
    messages: [{ role: "user", text: "Help me understand this draft." }],
    latestRun: {
      exerciseId: "fizzbuzz",
      language: "ts",
      source: ranSource,
      mode: "run",
      status: "completed",
      passed: 0,
      total: 0,
    },
  });
  expect(request?.latestRun?.output).toContain("run-version-one");
  expect(JSON.stringify(request)).not.toContain("labels.push");
  expect(JSON.stringify(request)).not.toContain('"solution"');
});

test("tutor receives completed check results including failures and test totals", async ({
  page,
}) => {
  const requests = await mockReplies(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Check tests", exact: true }).click();
  await expect(page.locator("#status")).toHaveText("1/5 passed");
  await openTutor(page);
  await ask(page, "Why did these tests fail?");
  await expect(panel(page)).toContainText("Try one small input first.");
  expect(requests[0]?.latestRun).toMatchObject({
    exerciseId: "fizzbuzz",
    language: "ts",
    mode: "tests",
    status: "completed",
    passed: 1,
    total: 5,
  });
  expect(requests[0]?.latestRun?.output).toContain("Single value");
  expect(requests[0]?.latestRun?.output).toContain("Both divisors");
});

test("documentation citations become safe clickable links and model HTML cannot execute", async ({
  page,
}) => {
  const reference =
    "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Remainder";
  const marker = "[source]";
  const text =
    "The remainder operator helps test divisibility. " +
    marker +
    '\n\n<img src="x" onerror="window.__tutorUnsafe=true"> [unsafe](javascript:alert(1))';
  await page.route("**/api/tutor", async (route) => {
    await fulfillEvents(route, [
      { type: "delta", text },
      {
        type: "done",
        text,
        citations: [
          {
            url: reference,
            title: "MDN remainder operator",
            startIndex: text.indexOf(marker),
            endIndex: text.indexOf(marker) + marker.length,
          },
        ],
      },
    ]);
  });
  await page.goto("/");
  await openTutor(page);
  await ask(page, "Explain remainder and link the documentation.");
  const link = panel(page).locator(`a[href="${reference}"]`).first();
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
  await expect(panel(page).locator('a[href^="javascript:"]')).toHaveCount(0);
  expect(
    await page.evaluate(
      () => (window as unknown as { __tutorUnsafe?: boolean }).__tutorUnsafe,
    ),
  ).toBeUndefined();
});

test("conversation history stays separate by exercise and language and survives reload", async ({
  page,
}) => {
  const requests = await mockReplies(
    page,
    (request) =>
      `Hint for ${request.exerciseId}/${request.language}: ${request.messages.at(-1)?.text ?? ""}`,
  );
  await page.goto("/");
  await openTutor(page);
  await ask(page, "TypeScript question");
  await expect(panel(page)).toContainText(
    "Hint for fizzbuzz/ts: TypeScript question",
  );
  await page.locator("#language-select").selectOption("js");
  await expect(panel(page)).not.toContainText("TypeScript question");
  await ask(page, "JavaScript question");
  await expect(panel(page)).toContainText(
    "Hint for fizzbuzz/js: JavaScript question",
  );
  await page.locator("#exercise-select").selectOption("reverse-string");
  await expect(panel(page)).not.toContainText("JavaScript question");
  await ask(page, "Reverse question");
  await expect(panel(page)).toContainText(
    "Hint for reverse-string/js: Reverse question",
  );
  await page.reload();
  await openTutor(page);
  await expect(panel(page)).toContainText(
    "Hint for reverse-string/js: Reverse question",
  );
  await page.locator("#exercise-select").selectOption("fizzbuzz");
  await expect(panel(page)).toContainText(
    "Hint for fizzbuzz/js: JavaScript question",
  );
  await page.locator("#language-select").selectOption("ts");
  await expect(panel(page)).toContainText(
    "Hint for fizzbuzz/ts: TypeScript question",
  );
  await expect(panel(page)).not.toContainText("Reverse question");
  await expect(panel(page)).not.toContainText("JavaScript question");
  await ask(page, "A follow-up question");
  await expect(panel(page)).toContainText(
    "Hint for fizzbuzz/ts: A follow-up question",
  );
  expect(requests.at(-1)?.messages).toEqual([
    { role: "user", text: "TypeScript question" },
    { role: "assistant", text: "Hint for fizzbuzz/ts: TypeScript question" },
    { role: "user", text: "A follow-up question" },
  ]);
});

test("new conversation clears only the active exercise and language", async ({
  page,
}) => {
  const requests = await mockReplies(
    page,
    (request) => `Answer: ${request.messages.at(-1)?.text ?? ""}`,
  );
  await page.goto("/");
  await openTutor(page);
  await ask(page, "Keep this TS conversation");
  await expect(panel(page)).toContainText("Answer: Keep this TS conversation");
  await page.locator("#language-select").selectOption("js");
  await ask(page, "Clear this JS conversation");
  await expect(panel(page)).toContainText("Answer: Clear this JS conversation");
  await panel(page)
    .getByRole("button", { name: "New conversation", exact: true })
    .click();
  await expect(panel(page)).not.toContainText("Clear this JS conversation");
  await ask(page, "Fresh JS question");
  await expect(panel(page)).toContainText("Answer: Fresh JS question");
  expect(requests.at(-1)?.messages).toEqual([
    { role: "user", text: "Fresh JS question" },
  ]);
  await page.locator("#language-select").selectOption("ts");
  await expect(panel(page)).toContainText("Answer: Keep this TS conversation");
});


test("tutor tracks code changes across questions, reloads and isolates exercise conversations", async ({ page }) => {
  const requests = await mockReplies(page, (req) => "Reviewed: " + (req.messages.at(-1)?.text ?? ""));
  await page.goto("/");
  const before = `function isPalindrome(text: string): boolean {
  const cleaned = text.replace(/[^A-Za-z0-9]/g, "").toLowerCase();
  for (let i = 0; i <= Math.floor(cleaned.length / 2); i++) {
    if (cleaned.at(i) !== cleaned.at(-(i + 1))) return false;
  }
  return true;
}`;
  const after = before.replace("i <= Math.floor", "i < Math.floor");
  await page.locator("#exercise-select").selectOption("valid-palindrome");
  await replaceDraft(page, before);
  await openTutor(page);
  await ask(page, "Why the extra comparison?");
  await expect(panel(page)).toContainText("Reviewed: Why the extra comparison?");
  expect(requests[0]?.revisions).toBeUndefined();
  await replaceDraft(page, after);
  await ask(page, "How about now?");
  await expect(panel(page)).toContainText("Reviewed: How about now?");
  expect(requests[1]?.source).toBe(after);
  expect(requests[1]?.revisions).toEqual([
    { question: "Why the extra comparison?", source: before },
  ]);
  await page.reload();
  await openTutor(page);
  await ask(page, "Have I changed anything else?");
  await expect(panel(page)).toContainText("Reviewed: Have I changed anything else?");
  expect(requests[2]?.revisions).toEqual([
    { question: "Why the extra comparison?", source: before },
    { question: "How about now?", source: after },
  ]);
  await page.locator("#exercise-select").selectOption("fizzbuzz");
  await ask(page, "Separate problem?");
  await expect(panel(page)).toContainText("Reviewed: Separate problem?");
  expect(requests[3]?.revisions).toBeUndefined();
  await page.locator("#exercise-select").selectOption("valid-palindrome");
  await ask(page, "Back to the original?");
  await expect(panel(page)).toContainText("Reviewed: Back to the original?");
  expect(requests[4]?.revisions?.map((r) => r.question)).toEqual([
    "Why the extra comparison?",
    "How about now?",
    "Have I changed anything else?",
  ]);
  await panel(page).getByRole("button", { name: "New conversation", exact: true }).click();
  await ask(page, "Fresh start?");
  await expect(panel(page)).toContainText("Reviewed: Fresh start?");
  expect(requests[5]?.revisions).toBeUndefined();
});

test("stream chunks appear progressively and Stop cancels without blocking the next question", async ({
  page,
}) => {
  await controlledStreams(page);
  await page.goto("/");
  await openTutor(page);
  await ask(page, "Give me one hint.");
  await expect.poll(() => requestCount(page)).toBe(1);
  await emit(page, 0, { type: "delta", text: "Start with " });
  await expect(panel(page)).toContainText("Start with");
  await expect(stop(page)).toBeVisible();
  await emit(page, 0, { type: "delta", text: "one small input." });
  await expect(panel(page)).toContainText("Start with one small input.");
  await stop(page).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { __tutorStream: StreamHarness }).__tutorStream
            .aborted,
      ),
    )
    .toEqual([0]);
  await expect(stop(page)).toBeHidden();
  await ask(page, "Continue with a second hint.");
  await expect.poll(() => requestCount(page)).toBe(2);
  await emit(page, 1, { type: "delta", text: "Now check the boundary." });
  await finishStream(page, 1, "Now check the boundary.");
  await expect(panel(page)).toContainText("Now check the boundary.");
  await expect(stop(page)).toBeHidden();
});

test("switching exercise aborts its stream and cannot leak a late answer into the next conversation", async ({
  page,
}) => {
  await controlledStreams(page);
  await page.goto("/");
  await openTutor(page);
  await ask(page, "An old exercise question");
  await expect.poll(() => requestCount(page)).toBe(1);
  await emit(page, 0, { type: "delta", text: "Old exercise partial hint" });
  await expect(panel(page)).toContainText("Old exercise partial hint");
  await page.locator("#exercise-select").selectOption("reverse-string");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { __tutorStream: StreamHarness }).__tutorStream
            .aborted,
      ),
    )
    .toEqual([0]);
  await expect(panel(page)).not.toContainText("Old exercise partial hint");
  await emit(page, 0, {
    type: "done",
    text: "Late old exercise answer",
    citations: [],
  });
  await ask(page, "A new exercise question");
  await expect.poll(() => requestCount(page)).toBe(2);
  await finishStream(page, 1, "New exercise answer");
  await expect(panel(page)).toContainText("New exercise answer");
  await expect(panel(page)).not.toContainText("Late old exercise answer");
  await expect(panel(page)).not.toContainText("An old exercise question");
  await page.locator("#exercise-select").selectOption("fizzbuzz");
  await expect(panel(page)).toContainText("An old exercise question");
  await expect(panel(page)).not.toContainText("New exercise answer");
});

for (const failure of ["stream", "HTTP 429"] as const) {
  test(`a retryable ${failure} error offers retry and resends one copy of the question`, async ({
    page,
  }) => {
    const requests: TutorRequest[] = [];
    await page.route("**/api/tutor", async (route) => {
      requests.push(route.request().postDataJSON() as TutorRequest);
      if (requests.length === 1 && failure === "HTTP 429") {
        await route.fulfill({
          status: 429,
          contentType: "application/json",
          headers: { "Retry-After": "60" },
          body: JSON.stringify({
            error: "The tutor is temporarily busy. Please try again.",
            retryable: true,
          }),
        });
        return;
      }
      await fulfillEvents(
        route,
        requests.length === 1
          ? [
              {
                type: "error",
                message: "The tutor is temporarily busy. Please try again.",
                retryable: true,
              },
            ]
          : [{ type: "done", text: "Recovered hint", citations: [] }],
      );
    });
    await page.goto("/");
    await openTutor(page);
    await ask(page, "Help me with the condition.");
    await expect(panel(page)).toContainText("temporarily busy");
    await panel(page)
      .getByRole("button", { name: "Retry response", exact: true })
      .click();
    await expect(panel(page)).toContainText("Recovered hint");
    expect(requests).toHaveLength(2);
    expect(requests[1]?.messages).toEqual([
      { role: "user", text: "Help me with the condition." },
    ]);
    await expect(
      panel(page).getByRole("button", { name: "Retry response", exact: true }),
    ).toBeHidden();
  });
}

test("an exercise switch discards a retry queued for the previous conversation", async ({
  page,
}) => {
  const requests: TutorRequest[] = [];
  await page.route("**/api/tutor", async (route) => {
    requests.push(route.request().postDataJSON() as TutorRequest);
    await fulfillEvents(
      route,
      requests.length === 1
        ? [
            {
              type: "error",
              message: "Please retry this question.",
              retryable: true,
            },
          ]
        : [{ type: "done", text: "A fresh exercise hint", citations: [] }],
    );
  });
  await page.goto("/");
  await openTutor(page);
  await ask(
    page,
    "Old question that should not be retried in another exercise",
  );
  await expect(panel(page)).toContainText("Please retry this question.");
  // Trigger navigation in the same task, before the asynchronous replacement
  // chat component can submit its queued retry.
  await page.evaluate(() => {
    document
      .querySelector<HTMLButtonElement>(
        '.tutor-footer button[aria-label="Retry response"]',
      )
      ?.click();
    const picker =
      document.querySelector<HTMLSelectElement>("#exercise-select");
    if (!picker) throw new Error("Missing exercise picker");
    picker.value = "reverse-string";
    picker.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect(panel(page).locator("#tutor-context")).toContainText(
    "Reverse a string",
  );
  await expect(input(page)).toBeEditable();
  await ask(page, "New question for the current exercise");
  await expect(panel(page)).toContainText("A fresh exercise hint");
  expect(requests).toHaveLength(2);
  expect(requests[1]).toMatchObject({
    exerciseId: "reverse-string",
    messages: [{ role: "user", text: "New question for the current exercise" }],
  });
});

test("chat keyboard shortcuts do not run code and themes preserve the conversation", async ({
  page,
}) => {
  await mockReplies(page, () => "Your conversation stays here.");
  await page.goto("/");
  await replaceDraft(page, 'console.log("should-not-run-from-chat");');
  await openTutor(page);
  await input(page).fill("Explain this concept.");
  await input(page).press("Control+Enter");
  await expect(page.locator("#console-output")).not.toContainText(
    "should-not-run-from-chat",
  );
  await expect(page.locator("#status")).toHaveText("");
  // Deep Chat may submit on Ctrl+Enter or reserve it for a newline. Send a
  // normal Enter only if the input still contains the unsent question.
  if ((await input(page).innerText()).trim()) await input(page).press("Enter");
  await expect(panel(page)).toContainText("Your conversation stays here.");
  const before = await page.locator("html").getAttribute("data-theme");
  await page.locator("#theme").click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme",
    before === "dark" ? "light" : "dark",
  );
  await expect(panel(page)).toContainText("Your conversation stays here.");
  await expect(input(page)).toBeEditable();
  await panel(page)
    .getByRole("button", { name: "Minimize tutor", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Code editor" })
    .press("Control+Enter");
  await expect(page.locator("#console-output")).toContainText(
    "should-not-run-from-chat",
  );
});

test("the tutor fits a narrow phone viewport in both themes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  for (let themeIndex = 0; themeIndex < 2; themeIndex++) {
    await openTutor(page);
    const bounds = await panel(page).boundingBox();
    expect(bounds).not.toBeNull();
    if (!bounds) throw new Error("Tutor panel has no layout bounds");
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(390);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(844);
    await expect(input(page)).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await panel(page)
      .getByRole("button", { name: "Minimize tutor", exact: true })
      .click();
    if (themeIndex === 0) await page.locator("#theme").click();
  }
});
