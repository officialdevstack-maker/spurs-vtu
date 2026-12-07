import sanitizeHtml from "sanitize-html";
import { WELCOME_RICH_CONTENT_PREFIX } from "@/lib/admin/welcome-content-constants";

export const WELCOME_HTML_LIMIT = 10_000;

const welcomeHtmlOptions: sanitizeHtml.IOptions = {
  allowedTags: [
    "a", "b", "blockquote", "br", "div", "em", "font", "h2", "h3", "h4",
    "i", "iframe", "img", "li", "ol", "p", "span", "strong", "u", "ul",
  ],
  allowedAttributes: {
    a: ["href", "target", "rel"],
    font: ["color"],
    iframe: ["allow", "allowfullscreen", "frameborder", "loading", "src", "title"],
    img: ["alt", "height", "src", "width"],
    span: ["style"],
  },
  allowedStyles: {
    span: {
      color: [/^#[\da-f]{3,8}$/i, /^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i],
    },
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowedSchemesByTag: { img: ["https"], iframe: ["https"] },
  allowProtocolRelative: false,
  allowedIframeHostnames: [
    "youtube.com", "www.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com",
    "player.vimeo.com",
  ],
  exclusiveFilter: (frame) => frame.tag === "iframe" && !frame.attribs.src,
  transformTags: {
    font: (_tagName, attributes) => {
      const color = attributes.color ?? "";
      const safeAttributes: sanitizeHtml.Attributes = /^#[\da-f]{3,8}$/i.test(color)
        ? { style: `color: ${color}` }
        : {};
      return {
        tagName: "span",
        attribs: safeAttributes,
      };
    },
  },
};

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

export function welcomeEditorContent(body: string): string {
  if (body.startsWith(WELCOME_RICH_CONTENT_PREFIX)) {
    return body.slice(WELCOME_RICH_CONTENT_PREFIX.length);
  }
  return escapeHtml(body).replace(/\r\n?|\n/g, "<br>");
}

export function sanitizeWelcomeHtml(html: string): { html: string; textLength: number } {
  let textLength = 0;
  const safeHtml = sanitizeHtml(html, {
    ...welcomeHtmlOptions,
    textFilter: (text) => {
      textLength += text.length;
      return text;
    },
  });
  return { html: safeHtml, textLength };
}

export function renderWelcomeBody(
  body: string,
  who: { name: string | null; username: string | null },
): string {
  const firstName = who.name?.trim().split(/\s+/)[0] || who.username?.trim() || "there";
  const username = who.username?.trim() || firstName;
  const safeBody = sanitizeWelcomeHtml(welcomeEditorContent(body)).html;
  const templated = safeBody
    .replace(/\{name\}/g, escapeHtml(firstName))
    .replace(/\{username\}/g, escapeHtml(username));
  return sanitizeWelcomeHtml(templated).html;
}
