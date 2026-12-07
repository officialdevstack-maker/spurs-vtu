"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { saveWelcome } from "@/app/admin/announcements/welcome/actions";
import { Switch } from "@/components/admin/airtime-data/panels";
import { POPUP_BODY_LIMIT, POPUP_CTA_LIMIT, POPUP_TITLE_LIMIT, renderTemplate, type WelcomePopup } from "@/lib/admin/announcements";
import { WELCOME_RICH_CONTENT_PREFIX } from "@/lib/admin/welcome-content-constants";

const field = "w-full rounded-xl border border-gray-300 bg-white px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#12343B] dark:border-white/15 dark:bg-[#10262B] dark:focus-visible:ring-[#F2B632]";
const toolbarButton = "rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12343B] dark:border-white/15 dark:hover:bg-white/10 dark:focus-visible:ring-[#F2B632]";
const richTags = new Set(["a", "b", "blockquote", "br", "div", "em", "font", "h2", "h3", "h4", "i", "iframe", "img", "li", "ol", "p", "span", "strong", "u", "ul"]);
const previewPerson = { name: "Jane Doe", username: "jane" };

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

function initialEditorValue(body: string): string {
  if (body.startsWith(WELCOME_RICH_CONTENT_PREFIX)) return body.slice(WELCOME_RICH_CONTENT_PREFIX.length);
  return escapeHtml(body).replace(/\r\n?|\n/g, "<br>");
}

function safeUrl(value: string, kind: "link" | "image" | "video"): boolean {
  const url = value.trim();
  if (url.startsWith("/") && !url.startsWith("//")) return kind !== "video";
  if (kind === "link" && url.startsWith("#")) return true;
  try {
    const parsed = new URL(url, "https://vtu.invalid");
    if (kind === "link") return ["http:", "https:", "mailto:"].includes(parsed.protocol);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function videoEmbedUrl(value: string): string | null {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (["youtube.com", "www.youtube.com", "m.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com", "youtu.be"].includes(host)) {
      const id = host === "youtu.be"
        ? url.pathname.slice(1)
        : url.searchParams.get("v") ?? url.pathname.match(/^\/(?:embed|shorts)\/([\w-]+)/)?.[1];
      return id && /^[\w-]{11}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
    }
    if (host === "vimeo.com" || host === "www.vimeo.com") {
      const id = url.pathname.match(/^\/(\d+)/)?.[1];
      return id ? `https://player.vimeo.com/video/${id}` : null;
    }
    return null;
  } catch {
    return null;
  }
}

function sanitizePreview(html: string): string {
  if (typeof DOMParser === "undefined") return "";
  const doc = new DOMParser().parseFromString(html, "text/html");

  for (const element of Array.from(doc.body.querySelectorAll("*")).reverse()) {
    const tag = element.tagName.toLowerCase();
    if (!richTags.has(tag)) {
      if (["iframe", "img", "script", "style"].includes(tag)) element.remove();
      else element.replaceWith(...Array.from(element.childNodes));
      continue;
    }

    if (tag === "font") {
      const color = element.getAttribute("color") ?? "";
      if (/^#[\da-f]{3,8}$/i.test(color)) element.setAttribute("style", `color: ${color}`);
      element.removeAttribute("color");
    }

    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase();
      const allowed = tag === "a"
        ? ["href", "target", "rel"].includes(name)
        : tag === "img"
          ? ["src", "alt", "width", "height"].includes(name)
          : tag === "iframe"
            ? ["src", "title", "allow", "allowfullscreen", "frameborder", "loading"].includes(name)
            : tag === "font"
              ? name === "style"
              : tag === "span"
                ? name === "style"
                : false;
      if (!allowed) {
        element.removeAttribute(attribute.name);
        continue;
      }

      if ((name === "href" && !safeUrl(attribute.value, "link")) ||
          (name === "src" && tag === "img" && !safeUrl(attribute.value, "image"))) {
        element.removeAttribute(attribute.name);
      }
      if (name === "src" && tag === "iframe") {
        try {
          const url = new URL(attribute.value);
          if (url.protocol !== "https:" || !["youtube.com", "www.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com", "player.vimeo.com"].includes(url.hostname)) {
            element.remove();
            break;
          }
        } catch {
          element.remove();
          break;
        }
      }
      if (name === "style" && !/^color:\s*(#[\da-f]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\))\s*;?$/i.test(attribute.value.trim())) {
        element.removeAttribute("style");
      }
    }

    if (tag === "img" && !element.hasAttribute("src")) element.remove();
  }

  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    node.nodeValue = (node.nodeValue ?? "")
      .replace(/\{name\}/g, previewPerson.name)
      .replace(/\{username\}/g, previewPerson.username);
  }
  return doc.body.innerHTML;
}

function RichTextEditor({ initialValue, onChange }: { initialValue: string; onChange: (html: string, textLength: number) => void }) {
  const editorRef = useRef<HTMLDivElement>(null);
  const onChangeRef = useRef(onChange);
  const [toolbarError, setToolbarError] = useState("");
  onChangeRef.current = onChange;

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const safeHtml = sanitizePreview(initialValue);
    editor.innerHTML = safeHtml;
    onChangeRef.current(safeHtml, editor.innerText.length);
  }, [initialValue]);

  function publish() {
    const editor = editorRef.current;
    if (!editor) return;
    onChangeRef.current(editor.innerHTML, editor.innerText.length);
  }

  function execute(command: string, value?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    publish();
  }

  function addLink() {
    const href = window.prompt("Enter a web address");
    if (!href) return;
    if (!safeUrl(href, "link")) {
      setToolbarError("Enter a valid web address or an on-site link.");
      return;
    }
    setToolbarError("");
    execute("createLink", href);
  }

  function addImage() {
    const src = window.prompt("Enter an HTTPS image address");
    if (!src) return;
    if (!safeUrl(src, "image")) {
      setToolbarError("Use an HTTPS image address or a path on this site.");
      return;
    }
    const alt = window.prompt("Describe the image (optional)") ?? "";
    setToolbarError("");
    execute("insertHTML", `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}">`);
  }

  function addVideo() {
    const value = window.prompt("Enter a YouTube or Vimeo video address");
    if (!value) return;
    const src = videoEmbedUrl(value);
    if (!src) {
      setToolbarError("Use a valid YouTube or Vimeo video address.");
      return;
    }
    setToolbarError("");
    execute("insertHTML", `<div><iframe src="${src}" title="Embedded video" loading="lazy" allowfullscreen></iframe></div><p><br></p>`);
  }

  return (
    <div className="overflow-hidden rounded-xl border border-gray-300 dark:border-white/15">
      <div role="toolbar" aria-label="Message formatting" className="flex flex-wrap gap-1 border-b border-gray-200 bg-gray-50 p-2 dark:border-white/10 dark:bg-white/5">
        <button type="button" aria-label="Bold" title="Bold" className={toolbarButton} onMouseDown={(event) => event.preventDefault()} onClick={() => execute("bold")}>B</button>
        <button type="button" aria-label="Italic" title="Italic" className={`${toolbarButton} italic`} onMouseDown={(event) => event.preventDefault()} onClick={() => execute("italic")}>I</button>
        <button type="button" aria-label="Underline" title="Underline" className={`${toolbarButton} underline`} onMouseDown={(event) => event.preventDefault()} onClick={() => execute("underline")}>U</button>
        <button type="button" title="Heading" className={toolbarButton} onMouseDown={(event) => event.preventDefault()} onClick={() => execute("formatBlock", "h3")}>Heading</button>
        <button type="button" title="Bulleted list" className={toolbarButton} onMouseDown={(event) => event.preventDefault()} onClick={() => execute("insertUnorderedList")}>• List</button>
        <button type="button" title="Numbered list" className={toolbarButton} onMouseDown={(event) => event.preventDefault()} onClick={() => execute("insertOrderedList")}>1. List</button>
        <button type="button" title="Gold text" className={`${toolbarButton} text-[#9A6B00]`} onMouseDown={(event) => event.preventDefault()} onClick={() => execute("foreColor", "#F2B632")}>A</button>
        <button type="button" title="Teal text" className={`${toolbarButton} text-[#087F8C]`} onMouseDown={(event) => event.preventDefault()} onClick={() => execute("foreColor", "#087F8C")}>A</button>
        <button type="button" className={toolbarButton} onMouseDown={(event) => event.preventDefault()} onClick={addLink}>Link</button>
        <button type="button" className={toolbarButton} onMouseDown={(event) => event.preventDefault()} onClick={addImage}>Image</button>
        <button type="button" className={toolbarButton} onMouseDown={(event) => event.preventDefault()} onClick={addVideo}>Video</button>
      </div>
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-label="Welcome message"
        aria-multiline="true"
        onInput={publish}
        className="min-h-36 max-h-80 overflow-y-auto bg-white px-4 py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#12343B] dark:bg-[#10262B] dark:focus-visible:ring-[#F2B632]"
      />
      {toolbarError && <p role="alert" className="border-t border-gray-200 px-3 py-2 text-xs text-[#C8432B] dark:border-white/10">{toolbarError}</p>}
    </div>
  );
}

export function WelcomeManager({ popup }: { popup: WelcomePopup }) {
  const [enabled, setEnabled] = useState(popup.enabled);
  const [showRepeatedly, setShowRepeatedly] = useState(popup.showRepeatedly);
  const [title, setTitle] = useState(popup.title);
  const initialBody = initialEditorValue(popup.body);
  const [body, setBody] = useState(initialBody);
  const [bodyLength, setBodyLength] = useState(0);
  const [previewBody, setPreviewBody] = useState("");
  const [ctaLabel, setCtaLabel] = useState(popup.ctaLabel);
  const [ctaHref, setCtaHref] = useState(popup.ctaHref);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function updateBody(html: string, textLength: number) {
    setBody(html);
    setBodyLength(textLength);
    setPreviewBody(sanitizePreview(html));
  }

  function save() {
    setError("");
    startTransition(async () => {
      const result = await saveWelcome({ enabled, showRepeatedly, title, body, ctaLabel, ctaHref });
      if (!result.ok) return setError(result.error);
      toast.success("Welcome message saved.");
    });
  }

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section className="space-y-5 rounded-2xl border border-gray-200 bg-white p-6 dark:border-white/10 dark:bg-white/5">
        <label className="flex items-center gap-3 text-sm font-medium">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="size-4" />
          Show this popup to customers
        </label>
        <div>
          <label htmlFor="welcome-title" className="mb-2 block text-sm font-medium">Title</label>
          <input id="welcome-title" value={title} maxLength={POPUP_TITLE_LIMIT} onChange={(e) => setTitle(e.target.value)} className={`${field} h-11`} />
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium">Message</label>
          <RichTextEditor initialValue={initialBody} onChange={updateBody} />
          <p className="mt-1 text-xs text-gray-600 dark:text-[#9FB3B7]">{bodyLength}/{POPUP_BODY_LIMIT} characters. Use {"{name}"} for the customer&apos;s first name and {"{username}"} for their username.</p>
          <p className="mt-1 text-xs text-gray-600 dark:text-[#9FB3B7]">Format text, add links and images, or embed a YouTube/Vimeo video.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="welcome-cta" className="mb-2 block text-sm font-medium">Button label (optional)</label>
            <input id="welcome-cta" value={ctaLabel} maxLength={POPUP_CTA_LIMIT} onChange={(e) => setCtaLabel(e.target.value)} className={`${field} h-11`} />
          </div>
          <div>
            <label htmlFor="welcome-href" className="mb-2 block text-sm font-medium">Button link</label>
            <input id="welcome-href" value={ctaHref} placeholder="/fund-wallet" onChange={(e) => setCtaHref(e.target.value)} className={`${field} h-11`} />
          </div>
        </div>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium">Show repeatedly</p>
            <p className="mt-1 text-xs text-gray-600 dark:text-[#9FB3B7]">
              When on, the popup returns each time a customer visits the dashboard, even after they dismiss it.
            </p>
          </div>
          <Switch
            checked={showRepeatedly}
            onChange={setShowRepeatedly}
            label="Show welcome popup repeatedly"
          />
        </div>
        {error && <p role="alert" className="text-sm text-[#C8432B]">{error}</p>}
        <button type="button" onClick={save} disabled={pending} className="h-11 rounded-xl bg-[#F2B632] px-6 text-sm font-semibold text-[#12343B] hover:bg-[#E5A720] disabled:cursor-not-allowed disabled:opacity-60">{pending ? "Saving..." : "Save"}</button>
      </section>
      <section aria-label="Preview">
        <p className="mb-3 text-sm font-medium text-gray-600 dark:text-[#9FB3B7]">Preview</p>
        <div className="grid place-items-center rounded-2xl bg-gray-100 p-8 dark:bg-white/5">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-[#12343B] shadow-xl dark:bg-[#10262B] dark:text-[#EEF3F4]">
            <Image src="/logo.png" alt="" width={44} height={44} className="rounded-xl" />
            <h2 className="mt-4 font-[family-name:var(--font-display)] text-2xl font-bold tracking-tight">{renderTemplate(title, previewPerson) || "Your title"}</h2>
            {previewBody
              ? <div className="welcome-message-content mt-2 text-sm leading-relaxed text-gray-600 dark:text-[#9FB3B7]" dangerouslySetInnerHTML={{ __html: previewBody }} />
              : <p className="mt-2 text-sm leading-relaxed text-gray-600 dark:text-[#9FB3B7]">Your message</p>}
            <div className="mt-6 flex flex-col gap-2">
              {ctaLabel && <span className="inline-flex h-11 items-center justify-center rounded-xl bg-[#F2B632] px-4 text-sm font-semibold text-[#12343B]">{ctaLabel}</span>}
              <span className="inline-flex h-11 items-center justify-center rounded-xl text-sm font-medium text-gray-600 dark:text-[#9FB3B7]">Maybe later</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
