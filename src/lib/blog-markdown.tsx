import type { ReactNode } from "react";

// A blog post's body, from Markdown to the page. A small reader of its own,
// so nothing a post contains can become markup: every word goes through
// React as text. It knows what a post needs and no more:
//
//   ## Heading          ### Smaller heading
//   A paragraph, with **bold**, *italic*, `code` and [links](https://…).
//   - a list            1. a numbered list           > a quote
//   ![What the picture shows](https://res.cloudinary.com/…)   on a line of its own
//
// The admin site keeps a copy for its preview (src/lib/blog-markdown.tsx there).

/** Pictures only from the blog's own storage; anything else isn't drawn. */
const IMAGE_HOST = /^https:\/\/res\.cloudinary\.com\//;
/** Links to a web page, or to a page of this site. */
const SAFE_LINK = /^(https?:\/\/|\/(?!\/)|mailto:)/i;

export const isBlogImage = (url: string | null | undefined): url is string => !!url && IMAGE_HOST.test(url);

/** A picture's address at a width that suits the page, in whatever format the browser reads best. */
export function sized(url: string, width: number): string {
  return IMAGE_HOST.test(url) && url.includes("/upload/") && !/\/upload\/[a-z]_/.test(url) ? url.replace("/upload/", `/upload/f_auto,q_auto,w_${width},c_limit/`) : url;
}

/** A heading's place on the page, for the Contents list: "what-you-need". */
export const anchorOf = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/[*`[\]()]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "section";

/** The post's main headings (##), in order, for its Contents list. */
export function headingsOf(text: string): { id: string; text: string }[] {
  const seen = new Map<string, number>();
  return text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((l) => /^##\s+/.test(l.trim()))
    .map((l) => {
      const words = l.trim().replace(/^##\s+/, "").replace(/[*`]/g, "");
      const base = anchorOf(words);
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      return { id: n ? `${base}-${n + 1}` : base, text: words };
    });
}

/** The words of a line, with **bold**, *italic*, `code` and [links](…). */
function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    const k = `${key}-${n++}`;
    if (m[1] !== undefined) out.push(<strong key={k} className="font-medium text-ink">{m[1]}</strong>);
    else if (m[2] !== undefined) out.push(<em key={k}>{m[2]}</em>);
    else if (m[3] !== undefined) out.push(<code key={k} className="rounded bg-surface-2 px-1.5 py-0.5 text-[0.9em]">{m[3]}</code>);
    else if (SAFE_LINK.test(m[5])) {
      const outside = /^https?:/i.test(m[5]);
      out.push(
        <a key={k} href={m[5]} {...(outside ? { target: "_blank", rel: "noopener" } : {})} className="text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-ink">
          {m[4]}
        </a>,
      );
    } else out.push(m[4]);
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const IMAGE_LINE = /^!\[([^\]]*)\]\(([^)\s]+)\)$/;

/** A post's body as page elements, set like the rest of the website. */
export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const ids = headingsOf(text);
  let heading = 0;
  const blocks: ReactNode[] = [];
  let i = 0;
  const key = () => `b${blocks.length}`;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) {
      i += 1;
      continue;
    }
    const image = line.match(IMAGE_LINE);
    if (image) {
      if (isBlogImage(image[2])) {
        blocks.push(
          <figure key={key()} className="my-10">
            {/* eslint-disable-next-line @next/next/no-img-element -- the post's own picture, sized by its storage */}
            <img src={sized(image[2], 1400)} alt={image[1]} loading="lazy" className="w-full rounded-[10px]" />
            {image[1] && <figcaption className="mt-3 type-small text-muted">{image[1]}</figcaption>}
          </figure>,
        );
      }
      i += 1;
    } else if (/^###\s+/.test(line)) {
      blocks.push(
        <h3 key={key()} className="mt-10 mb-3 text-[20px] leading-snug font-medium">
          {inline(line.replace(/^###\s+/, ""), key())}
        </h3>,
      );
      i += 1;
    } else if (/^##\s+/.test(line)) {
      blocks.push(
        <h2 key={key()} id={ids[heading++]?.id} className="mt-16 mb-6 scroll-mt-28 type-display-sm">
          {inline(line.replace(/^##\s+/, ""), key())}
        </h2>,
      );
      i += 1;
    } else if (/^>\s?/.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) quote.push(lines[i++].trim().replace(/^>\s?/, ""));
      blocks.push(
        <blockquote key={key()} className="my-10 border-l border-ink pl-6 font-serif text-[24px] leading-[1.35] text-ink">
          {inline(quote.join(" "), key())}
        </blockquote>,
      );
    } else if (/^[-*]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      const ordered = /^\d+\.\s+/.test(line);
      const item = ordered ? /^\d+\.\s+/ : /^[-*]\s+/;
      const items: string[] = [];
      while (i < lines.length && item.test(lines[i].trim())) items.push(lines[i++].trim().replace(item, ""));
      const k = key();
      const list = items.map((x, n) => (
        <li key={n} className="pl-1.5">
          {inline(x, `${k}-${n}`)}
        </li>
      ));
      blocks.push(
        ordered ? (
          <ol key={k} className="my-6 list-decimal space-y-2.5 pl-6 type-body text-muted marker:text-faint">
            {list}
          </ol>
        ) : (
          <ul key={k} className="my-6 list-disc space-y-2.5 pl-6 type-body text-muted marker:text-faint">
            {list}
          </ul>
        ),
      );
    } else {
      // A paragraph runs until a blank line or another kind of block.
      const para: string[] = [];
      while (i < lines.length && lines[i].trim() && !/^(#{2,3}\s|>\s?|[-*]\s|\d+\.\s)/.test(lines[i].trim()) && !IMAGE_LINE.test(lines[i].trim())) para.push(lines[i++].trim());
      blocks.push(
        <p key={key()} className="my-5 type-body text-muted">
          {inline(para.join(" "), key())}
        </p>,
      );
    }
  }
  return <div className="[&>:first-child]:mt-0">{blocks}</div>;
}

/** A line's words without its Markdown marks: for search engines and feeds. */
export const plainText = (line: string) =>
  line
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*`]/g, "")
    .replace(/^\s*(#{1,6}|>|[-*]|\d+\.)\s+/, "")
    .trim();

/** How many words the post has. */
export const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

/**
 * The post's questions and answers, when it has a section headed "Frequently
 * asked questions" (or "FAQ", "Common questions", "Questions and answers"):
 * each ### under it is a question and the lines after it the answer. They go
 * to search and AI engines as question-and-answer data.
 */
export function faqOf(text: string): { question: string; answer: string }[] {
  const out: { question: string; answer: string }[] = [];
  let inside = false;
  let open: { question: string; answer: string[] } | null = null;
  const close = () => {
    if (open && open.answer.length) out.push({ question: open.question, answer: open.answer.join(" ") });
    open = null;
  };
  for (const raw of text.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    if (/^##\s+/.test(line)) {
      close();
      inside = /^##\s+(frequently asked questions|faqs?|common questions|questions and answers)\s*$/i.test(line);
    } else if (inside && /^###\s+/.test(line)) {
      close();
      open = { question: plainText(line), answer: [] };
    } else if (inside && open && line && !/^!\[/.test(line)) {
      open.answer.push(plainText(line));
    }
  }
  close();
  return out.slice(0, 20);
}

/** About how long a post takes to read, in minutes. */
export const readingMinutes = (text: string) => Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / 220));
