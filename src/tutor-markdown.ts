import { Remarkable } from "remarkable";
import { safeResourceUrl } from "./tutor-client";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const markdown = new Remarkable({
  html: false,
  breaks: true,
  typographer: false,
});
// Remarkable supports this documented runtime hook; @types omits its declaration.
const inline = markdown.inline as typeof markdown.inline & {
  validateLink(url: string): boolean;
};
inline.validateLink = (url: string): boolean => safeResourceUrl(url) !== null;
// Disable image rendering before HTML reaches the DOM, including reference images.
markdown.renderer.rules.image = (tokens, index): string =>
  escapeHtml(tokens[index]?.alt ?? "");
markdown.renderer.rules.link_open = (tokens, index): string => {
  const url = safeResourceUrl(tokens[index]?.href ?? "");
  return url
    ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">`
    : "<a>";
};

/** HTML comes exclusively from the restricted Markdown renderer, never the model. */
export function renderTutorMarkdown(text: string): string {
  return `<div class="tutor-markdown">${markdown.render(text)}</div>`;
}
