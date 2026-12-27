"use client";

import React from "react";

/**
 * Safe, zero-dependency inline & block Markdown renderer for assistant messages.
 * Renders strictly to React elements — never uses dangerouslySetInnerHTML, so
 * untrusted text echoed from restaurant descriptions cannot inject HTML or scripts.
 */

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Matches: **bold**, `code`, or *italic*
  const pattern = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${partIdx}`;
    partIdx += 1;

    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={key} className="font-semibold text-ink">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={key}
          className="rounded-md border border-line bg-coral-soft/55 px-1.5 py-0.5 font-mono text-[0.86em] font-medium text-cocoa break-all"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else {
      nodes.push(token);
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

export function AssistantMarkdown({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let blockIdx = 0;

  while (i < lines.length) {
    const rawLine = lines[i] ?? "";
    const trimmed = rawLine.trim();

    if (trimmed.length === 0) {
      i += 1;
      continue;
    }

    // Horizontal rule (---, ***, ___)
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(<hr key={`b-${blockIdx}`} className="my-2 border-line" />);
      blockIdx += 1;
      i += 1;
      continue;
    }

    // Headings (# .. ###)
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      blocks.push(
        <p
          key={`b-${blockIdx}`}
          className="mt-2 font-semibold text-ink first:mt-0 break-words"
        >
          {renderInline(headingMatch[2], `h-${blockIdx}`)}
        </p>
      );
      blockIdx += 1;
      i += 1;
      continue;
    }

    // Unordered list (- or *)
    if (/^[-*]\s+/.test(trimmed)) {
      const items: React.ReactNode[] = [];
      let itemIdx = 0;
      while (i < lines.length) {
        const l = (lines[i] ?? "").trim();
        const m = l.match(/^[-*]\s+(.+)$/);
        if (!m) break;
        items.push(
          <li key={`ul-${blockIdx}-${itemIdx}`} className="leading-relaxed break-words">
            {renderInline(m[1], `uli-${blockIdx}-${itemIdx}`)}
          </li>
        );
        itemIdx += 1;
        i += 1;
      }
      blocks.push(
        <ul key={`b-${blockIdx}`} className="list-disc space-y-1 pl-5">
          {items}
        </ul>
      );
      blockIdx += 1;
      continue;
    }

    // Ordered list (1. 2. ...)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: React.ReactNode[] = [];
      let itemIdx = 0;
      while (i < lines.length) {
        const l = (lines[i] ?? "").trim();
        const m = l.match(/^\d+\.\s+(.+)$/);
        if (!m) break;
        items.push(
          <li key={`ol-${blockIdx}-${itemIdx}`} className="leading-relaxed break-words">
            {renderInline(m[1], `oli-${blockIdx}-${itemIdx}`)}
          </li>
        );
        itemIdx += 1;
        i += 1;
      }
      blocks.push(
        <ol key={`b-${blockIdx}`} className="list-decimal space-y-1 pl-5">
          {items}
        </ol>
      );
      blockIdx += 1;
      continue;
    }

    // Paragraph (collapse consecutive non-blank, non-list lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const l = (lines[i] ?? "").trim();
      if (
        l.length === 0 ||
        /^(?:-{3,}|\*{3,}|_{3,})$/.test(l) ||
        /^(#{1,3})\s+/.test(l) ||
        /^[-*]\s+/.test(l) ||
        /^\d+\.\s+/.test(l)
      ) {
        break;
      }
      paraLines.push(l);
      i += 1;
    }
    blocks.push(
      <p key={`b-${blockIdx}`} className="leading-relaxed break-words">
        {renderInline(paraLines.join(" "), `p-${blockIdx}`)}
      </p>
    );
    blockIdx += 1;
  }

  return <div className="min-w-0 space-y-2 break-words">{blocks}</div>;
}
