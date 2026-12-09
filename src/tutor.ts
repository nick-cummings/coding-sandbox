import "./tutor.css";
import type { DeepChat } from "deep-chat";
import type { Signals } from "deep-chat/dist/types/handler";
import {
  TutorClientError,
  TutorHistory,
  formatTutorCitations,
  makeTutorRequest,
  readTutorStream,
  safeResourceUrl,
} from "./tutor-client";
import {
  TUTOR_LIMITS,
  type TutorContext,
  type TutorMessage,
} from "./tutor-types";

export interface TutorOptions {
  getContext: () => TutorContext;
  endpoint?: string;
}
export interface TutorWidget {
  syncContext(): void;
  syncTheme(): void;
  destroy(): void;
}
type CancelReason = "stop" | "switch" | "reset" | "destroy";
interface ActiveResponse {
  controller: AbortController;
  key: string;
  messages: TutorMessage[];
  text: string;
  reason?: CancelReason;
}

function icon(pathData: string): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  for (const [key, value] of Object.entries({
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "1.7",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
  }))
    svg.setAttribute(key, value);
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", pathData);
  svg.append(path);
  return svg;
}
function button(
  label: string,
  className: string,
  text = label,
): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  element.className = className;
  element.setAttribute("aria-label", label);
  element.title = label;
  element.textContent = text;
  return element;
}
function lastInput(value: unknown): string | undefined {
  if (
    !value ||
    typeof value !== "object" ||
    !("messages" in value) ||
    !Array.isArray(value.messages)
  )
    return undefined;
  const last: unknown = value.messages.at(-1);
  if (
    !last ||
    typeof last !== "object" ||
    !("text" in last) ||
    typeof last.text !== "string"
  )
    return undefined;
  return last.text.trim();
}

/** A reusable chat widget; the host supplies context and owns code execution. */
export function createTutor(options: TutorOptions): TutorWidget {
  let browserStorage: Storage | null = null;
  try {
    browserStorage = localStorage;
  } catch {
    /* Private browsing may disable storage. */
  }
  const history = new TutorHistory(browserStorage);
  let contextKey = TutorHistory.key(options.getContext());
  let messages = history.read(contextKey);
  let active: ActiveResponse | undefined;
  let chat: DeepChat | undefined;
  let isOpen = false;
  let destroyed = false;
  let mountVersion = 0;
  let retryText: string | undefined;
  let observer: MutationObserver | undefined;
  let loaded: Promise<typeof import("./tutor-markdown")> | undefined;

  const launcher = button("Open coding tutor", "tutor-launcher", "");
  launcher.id = "tutor-launcher";
  launcher.append(
    icon(
      "M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z",
    ),
  );
  launcher.setAttribute("aria-expanded", "false");
  launcher.setAttribute("aria-controls", "tutor-panel");

  const panel = document.createElement("section");
  panel.id = "tutor-panel";
  panel.className = "tutor-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Coding tutor");
  panel.hidden = true;
  const heading = document.createElement("header");
  heading.className = "tutor-heading";
  const headingText = document.createElement("div");
  headingText.className = "tutor-heading-text";
  const title = document.createElement("h2");
  title.textContent = "Coding tutor";
  const contextLabel = document.createElement("span");
  contextLabel.className = "tutor-context";
  contextLabel.id = "tutor-context";
  headingText.append(title, contextLabel);
  const newConversation = button(
    "New conversation",
    "tutor-small-button",
    "New chat",
  );
  const minimize = button("Minimize tutor", "tutor-close", "");
  minimize.append(icon("M6 12h12"));
  heading.append(headingText, newConversation, minimize);
  const description = document.createElement("p");
  description.className = "tutor-description";
  description.textContent =
    "Uses this exercise, your code and latest run. Start with a hint, explore a concept, or ask for docs.";
  const host = document.createElement("div");
  host.className = "tutor-chat-host";
  const footer = document.createElement("div");
  footer.className = "tutor-footer";
  const status = document.createElement("p");
  status.className = "tutor-status";
  status.id = "tutor-status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  const stop = button("Stop response", "tutor-small-button", "Stop");
  const retry = button("Retry response", "tutor-small-button", "Retry");
  stop.hidden = true;
  retry.hidden = true;
  footer.append(status, stop, retry);
  panel.append(heading, description, host, footer);
  document.body.append(panel, launcher);

  function setStatus(text: string, error = false): void {
    status.textContent = text;
    status.dataset.error = String(error);
  }
  function idleStatus(): void {
    setStatus(
      history.persistent
        ? "History saved on this device."
        : "History stays in this tab.",
    );
  }
  function setBusy(busy: boolean): void {
    stop.hidden = !busy;
  }
  function cancel(reason: CancelReason): void {
    if (!active) return;
    active.reason = reason;
    active.controller.abort();
  }
  function contextTitle(): void {
    const context = options.getContext();
    contextLabel.textContent = `${context.exerciseTitle} · ${context.language === "ts" ? "TypeScript" : "JavaScript"}`;
  }
  function hardenContent(component: DeepChat): void {
    const root = component.shadowRoot;
    if (!root) return;
    root
      .querySelector<HTMLElement>("#text-input")
      ?.setAttribute("aria-label", "Message tutor");
    root
      .querySelector<HTMLElement>("#submit-button")
      ?.setAttribute("aria-label", active ? "Stop generating" : "Send message");
    for (const anchor of root.querySelectorAll<HTMLAnchorElement>("a[href]")) {
      const url = safeResourceUrl(anchor.getAttribute("href") ?? "");
      if (!url) anchor.removeAttribute("href");
      else {
        anchor.href = url;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
      }
    }
    for (const pre of root.querySelectorAll<HTMLPreElement>(
      ".tutor-markdown pre",
    )) {
      if (pre.querySelector("button")) continue;
      const code = pre.querySelector("code");
      const copy = button("Copy code", "tutor-copy-code", "Copy");
      copy.onclick = () => {
        void navigator.clipboard
          .writeText(code?.textContent ?? "")
          .then(() => {
            copy.textContent = "Copied";
          })
          .catch(() => {
            copy.textContent = "Select to copy";
          });
      };
      pre.append(copy);
    }
  }

  async function respond(
    body: unknown,
    signals: Signals,
    component: DeepChat,
    render: (text: string) => string,
  ): Promise<void> {
    const text = lastInput(body);
    if (!text || text.length > TUTOR_LIMITS.messageChars || active) {
      setStatus("Enter a question of up to 8,000 characters.", true);
      signals.onClose();
      return;
    }
    const context = options.getContext();
    const response: ActiveResponse = {
      controller: new AbortController(),
      key: TutorHistory.key(context),
      messages: [...messages, { role: "user", text }],
      text: "",
    };
    active = response;
    messages = response.messages;
    history.write(response.key, messages);
    retryText = undefined;
    retry.hidden = true;
    setBusy(true);
    setStatus("Thinking…");
    signals.stopClicked.listener = () => cancel("stop");
    signals.onOpen();
    const timeout = setTimeout(
      () =>
        response.controller.abort(
          new TutorClientError("The tutor took too long. Please retry."),
        ),
      TUTOR_LIMITS.timeoutMs + 5_000,
    );
    try {
      // Capture code once per submitted tutor question, not on each keystroke.
      // Read older versions before recording this turn, so a follow-up can
      // compare the new source with the code previously discussed.
      const revisions = history.readRevisions(response.key);
      const payload = makeTutorRequest(context, response.messages, revisions);
      history.recordRevision(response.key, text, context.source);
      const result = await fetch(options.endpoint ?? "/api/tutor", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "text/event-stream",
        },
        credentials: "same-origin",
        body: JSON.stringify(payload),
        signal: response.controller.signal,
      });
      await readTutorStream(
        result,
        async (event) => {
          if (
            active !== response ||
            contextKey !== response.key ||
            response.controller.signal.aborted
          )
            return;
          if (event.type === "status") setStatus(event.text);
          if (event.type === "delta") {
            response.text += event.text;
            setStatus("Responding…");
            await signals.onResponse({
              html: render(response.text),
              overwrite: true,
            });
          } else if (event.type === "done") {
            response.text = formatTutorCitations(event.text, event.citations);
            await signals.onResponse({
              html: render(response.text),
              overwrite: true,
            });
            if (
              active !== response ||
              contextKey !== response.key ||
              response.controller.signal.aborted
            )
              return;
            response.messages.push({ role: "assistant", text: response.text });
            history.write(response.key, response.messages);
            messages = response.messages;
            idleStatus();
          }
          hardenContent(component);
        },
        response.controller.signal,
      );
    } catch (error: unknown) {
      const cancelled = response.reason !== undefined;
      if (
        response.reason !== "reset" &&
        response.reason !== "destroy" &&
        response.text
      ) {
        const partial = `${response.text}\n\n_Response ${cancelled ? "stopped" : "interrupted"}._`;
        response.messages.push({ role: "assistant", text: partial });
        history.write(response.key, response.messages);
        if (active === response && contextKey === response.key) {
          await signals.onResponse({ html: render(partial), overwrite: true });
          if (active === response && contextKey === response.key)
            messages = response.messages;
        }
      }
      if (active === response && contextKey === response.key) {
        const reason = response.controller.signal.reason;
        const failure = reason instanceof TutorClientError ? reason : error;
        const message =
          response.reason === "stop"
            ? "Response stopped. You can ask a follow-up or retry."
            : failure instanceof TutorClientError
              ? failure.message
              : "Couldn’t connect to the tutor. Please retry.";
        setStatus(message, !cancelled);
        retryText = text;
        retry.hidden =
          failure instanceof TutorClientError &&
          !failure.retryable &&
          !cancelled;
      }
    } finally {
      clearTimeout(timeout);
      signals.onClose();
      if (active === response) {
        active = undefined;
        setBusy(false);
        hardenContent(component);
      }
    }
  }

  async function mountChat(): Promise<DeepChat | undefined> {
    const version = ++mountVersion;
    observer?.disconnect();
    chat = undefined;
    host.replaceChildren();
    const placeholder = document.createElement("p");
    placeholder.className = "tutor-placeholder";
    placeholder.textContent = "Loading your tutor…";
    host.append(placeholder);
    try {
      loaded ??= Promise.all([
        import("deep-chat"),
        import("./tutor-markdown"),
      ]).then(([, renderer]) => renderer);
      const { renderTutorMarkdown } = await loaded;
      if (destroyed || version !== mountVersion) return;
      const component = document.createElement("deep-chat");
      chat = component;
      component.id = "tutor-chat";
      component.setAttribute("aria-label", "Tutor conversation");
      component.chatStyle = {
        width: "100%",
        height: "100%",
        border: "none",
        backgroundColor: "var(--paper)",
        color: "var(--text)",
        fontFamily: "var(--font)",
        fontSize: "13px",
      };
      component.remarkable = {
        html: false,
        breaks: true,
        linkTarget: "_blank",
      };
      component.requestBodyLimits = {
        maxMessages: TUTOR_LIMITS.historyMessages,
        totalMessagesMaxCharLength: TUTOR_LIMITS.historyChars,
      };
      component.history = messages.map((message) =>
        message.role === "assistant"
          ? { role: "ai", html: renderTutorMarkdown(message.text) }
          : { role: "user", text: message.text },
      );
      component.introMessage = {
        text: "What would you like to work through? I can help you find the next step, understand a concept, or explore the documentation.",
      };
      component.textInput = {
        characterLimit: TUTOR_LIMITS.messageChars,
        placeholder: {
          text: "Ask for a hint, an explanation, or docs…",
          style: { color: "var(--muted)" },
        },
        styles: {
          container: {
            width: "calc(100% - 26px)",
            backgroundColor: "var(--subtle)",
            border: "1px solid var(--border)",
            borderRadius: "9px",
            boxShadow: "none",
            margin: "10px 13px 7px",
            minHeight: "42px",
          },
          text: {
            color: "var(--text)",
            fontSize: "14px",
            padding: "11px 40px 11px 10px",
          },
          focus: { borderColor: "var(--accent)" },
        },
      };
      component.messageStyles = {
        default: {
          shared: {
            bubble: { fontSize: "13px", lineHeight: "1.65", maxWidth: "87%" },
          },
          user: {
            bubble: {
              backgroundColor: "var(--accent-fill)",
              color: "var(--text)",
              borderRadius: "12px 12px 3px 12px",
            },
          },
          ai: {
            bubble: { backgroundColor: "var(--paper)", color: "var(--text)" },
          },
        },
        html: {
          shared: {
            bubble: {
              backgroundColor: "transparent",
              color: "var(--text)",
              padding: "4px 6px",
              maxWidth: "94%",
            },
          },
        },
        intro: {
          bubble: {
            backgroundColor: "var(--subtle)",
            color: "var(--muted)",
            padding: "13px",
            borderRadius: "10px",
            fontSize: "13px",
            lineHeight: "1.65",
          },
        },
      };
      component.submitButtonStyles = {
        position: "inside-end",
        submit: {
          svg: {
            styles: { default: { fill: "var(--accent)", filter: "none" } },
          },
        },
        stop: {
          svg: {
            styles: { default: { fill: "var(--accent)", filter: "none" } },
          },
        },
      };
      component.auxiliaryStyle = `
        #messages { padding: 14px 9px 0; } #text-input { min-height: 20px; }
        .tutor-markdown { font: 13px/1.65 var(--font); color: var(--text); overflow-wrap: anywhere; }
        .tutor-markdown p:first-child { margin-top: 0; } .tutor-markdown p:last-child { margin-bottom: 0; }
        .tutor-markdown a { color: var(--accent); text-decoration: underline; text-underline-offset: 2px; }
        .tutor-markdown ul, .tutor-markdown ol { padding-left: 21px; }
        .tutor-markdown code { font: 12px/1.65 var(--mono); background: var(--inset); padding: 1px 4px; border-radius: 3px; }
        .tutor-markdown pre { position: relative; padding: 32px 12px 12px; background: var(--inset); color: var(--text); border: 1px solid var(--border); border-radius: 8px; overflow-x: auto; white-space: pre; }
        .tutor-markdown pre code { background: none; padding: 0; }
        .tutor-copy-code { position: absolute; top: 5px; right: 6px; font: 10px var(--font); border: 1px solid var(--border); background: var(--paper); color: var(--muted); border-radius: 4px; padding: 3px 6px; cursor: pointer; }
        .tutor-markdown table { border-collapse: collapse; max-width: 100%; display: block; overflow-x: auto; }
        .tutor-markdown th, .tutor-markdown td { border: 1px solid var(--border); padding: 5px 8px; }
        :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
        ::-webkit-scrollbar-thumb { background: var(--border); } ::-webkit-scrollbar-track { background: var(--paper); }
      `;
      component.connect = {
        stream: true,
        handler: (body: unknown, signals: Signals) => {
          void respond(body, signals, component, renderTutorMarkdown);
        },
      };
      component.onComponentRender = () => {
        if (destroyed || version !== mountVersion || chat !== component) return;
        hardenContent(component);
        const shadow = component.shadowRoot;
        if (shadow) {
          observer?.disconnect();
          observer = new MutationObserver(() => hardenContent(component));
          observer.observe(shadow, { childList: true, subtree: true });
          shadow.addEventListener(
            "click",
            (event) => {
              const anchor = event
                .composedPath()
                .find(
                  (target): target is HTMLAnchorElement =>
                    target instanceof HTMLAnchorElement,
                );
              if (anchor && !safeResourceUrl(anchor.getAttribute("href") ?? ""))
                event.preventDefault();
            },
            true,
          );
        }
        if (isOpen && version === mountVersion) focusComposer(component, version);
      };
      host.replaceChildren(component);
      idleStatus();
      return component;
    } catch {
      if (destroyed || version !== mountVersion) return;
      loaded = undefined;
      placeholder.textContent =
        "The tutor panel couldn’t load. Check your connection and retry.";
      setStatus("Couldn’t load the tutor.", true);
      retry.hidden = false;
    }
  }
  function focusComposer(component: DeepChat, expectedVersion: number): void {
    // Keyboard activation can complete after Deep Chat's first render callback.
    // Focus on the next frame, after the launcher key event and shadow DOM mount.
    requestAnimationFrame(() => {
      if (destroyed || !isOpen || chat !== component || mountVersion !== expectedVersion)
        return;
      const input = component.shadowRoot?.getElementById("text-input");
      if (input instanceof HTMLElement) input.focus({ preventScroll: true });
      else component.focusInput();
    });
  }
  function open(): void {
    isOpen = true;
    panel.hidden = false;
    launcher.setAttribute("aria-expanded", "true");
    contextTitle();
    if (!chat) void mountChat();
    else focusComposer(chat, mountVersion);
  }
  function close(): void {
    isOpen = false;
    panel.hidden = true;
    launcher.setAttribute("aria-expanded", "false");
    launcher.focus();
  }
  launcher.onclick = () => (isOpen ? close() : open());
  minimize.onclick = close;
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  });
  stop.onclick = () => cancel("stop");
  newConversation.onclick = () => {
    cancel("reset");
    active = undefined;
    messages = [];
    history.write(contextKey, messages);
    history.clearRevisions(contextKey);
    retryText = undefined;
    retry.hidden = true;
    setBusy(false);
    void mountChat();
  };
  retry.onclick = () => {
    const text = retryText;
    retry.hidden = true;
    retryText = undefined;
    if (text === undefined) {
      void mountChat();
      return;
    }
    let index = messages.length - 1;
    while (index >= 0 && messages[index]?.role !== "user") index--;
    messages = messages.slice(0, Math.max(0, index));
    history.write(contextKey, messages);
    const retryKey = contextKey;
    const mounting = mountChat();
    const retryVersion = mountVersion;
    void mounting.then((component) => {
      if (
        !component ||
        destroyed ||
        retryKey !== contextKey ||
        retryVersion !== mountVersion ||
        chat !== component
      )
        return;
      // Deep Chat initializes methods when its render callback fires.
      let submitted = false;
      const submit = (): void => {
        if (
          submitted ||
          destroyed ||
          retryKey !== contextKey ||
          retryVersion !== mountVersion ||
          chat !== component
        )
          return;
        submitted = true;
        component.submitUserMessage({ text });
      };
      // Updating a Deep Chat property after mount re-renders its internal state.
      // Its native event lets us wait without invalidating the submit handler.
      const scheduleSubmit = (): void => {
        setTimeout(submit, 0);
      };
      if (component.shadowRoot?.getElementById("text-input")) scheduleSubmit();
      else component.addEventListener("render", scheduleSubmit, { once: true });
    });
  };
  contextTitle();
  idleStatus();
  return {
    syncContext(): void {
      const next = TutorHistory.key(options.getContext());
      contextTitle();
      if (next === contextKey) return;
      cancel("switch");
      active = undefined;
      contextKey = next;
      messages = history.read(next);
      retryText = undefined;
      retry.hidden = true;
      setBusy(false);
      if (chat || isOpen) void mountChat();
      else idleStatus();
    },
    syncTheme(): void {
      // Shared CSS variables cross the shadow boundary; avoid re-rendering an active stream.
      if (chat)
        chat.style.colorScheme =
          document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    },
    destroy(): void {
      destroyed = true;
      mountVersion++;
      cancel("destroy");
      active = undefined;
      observer?.disconnect();
      panel.remove();
      launcher.remove();
    },
  };
}
