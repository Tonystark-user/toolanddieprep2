// ─────────────────────────────────────────────────────────────────────────────
// WebpageRenderer  –  cleanly formats subject sections into a readable webpage.
// Supports headings (##, ###), bullet/numbered lists, bold, italic, and
// code/formula blocks without external dependencies or unsafe HTML injection.
// ─────────────────────────────────────────────────────────────────────────────
import React from "react";
import type { SubjectSection } from "@/lib/schemas";

function formatInline(text: string): React.ReactNode[] {
  // Tokenize **bold**, *italic*, and `code`
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={i} className="font-semibold text-foreground">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={i} className="italic">{part.slice(1, -1)}</em>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={i} className="rounded bg-secondary px-1.5 py-0.5 text-xs font-mono text-primary">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

function renderBody(body: string): React.ReactNode {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const nodes: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Fenced code / formula block
    if (trimmed.startsWith("```")) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      nodes.push(
        <pre
          key={`code-${i}`}
          className="rounded-lg border border-border bg-background/80 p-3.5 text-xs font-mono overflow-x-auto text-primary/95"
        >
          <code>{codeLines.join("\n")}</code>
        </pre>,
      );
      continue;
    }

    // Blank line
    if (!trimmed) {
      i++;
      continue;
    }

    // Subheadings
    if (trimmed.startsWith("### ")) {
      nodes.push(
        <h4 key={`h4-${i}`} className="text-base font-semibold text-foreground pt-2">
          {formatInline(trimmed.slice(4))}
        </h4>,
      );
      i++;
      continue;
    }
    if (trimmed.startsWith("## ") || trimmed.startsWith("# ")) {
      const sliceLen = trimmed.startsWith("## ") ? 3 : 2;
      nodes.push(
        <h3 key={`h3-${i}`} className="text-lg font-semibold text-foreground pt-2">
          {formatInline(trimmed.slice(sliceLen))}
        </h3>,
      );
      i++;
      continue;
    }

    // Bullet list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ""));
        i++;
      }
      nodes.push(
        <ul key={`ul-${i}`} className="list-disc pl-5 space-y-1.5 text-sm text-foreground/90">
          {items.map((item, idx) => (
            <li key={idx}>{formatInline(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    // Numbered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i++;
      }
      nodes.push(
        <ol key={`ol-${i}`} className="list-decimal pl-5 space-y-1.5 text-sm text-foreground/90">
          {items.map((item, idx) => (
            <li key={idx}>{formatInline(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Regular paragraph (merge consecutive non-special lines)
    const paraLines: string[] = [trimmed];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !lines[i].trim().startsWith("#") &&
      !lines[i].trim().startsWith("```") &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    nodes.push(
      <p key={`p-${i}`} className="text-sm leading-relaxed text-foreground/90">
        {formatInline(paraLines.join(" "))}
      </p>,
    );
  }

  return nodes;
}

export function WebpageRenderer({ sections }: { sections: SubjectSection[] }) {
  if (!sections || sections.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
        No webpage content added to this subject yet.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Table of contents when 2+ sections */}
      {sections.length > 1 && (
        <nav className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
            On this page
          </p>
          <div className="flex flex-wrap gap-2">
            {sections.map((sec, idx) => (
              <a
                key={sec.id}
                href={`#section-${sec.id}`}
                className="text-xs px-2.5 py-1 rounded-md bg-secondary text-foreground hover:text-primary transition"
              >
                {idx + 1}. {sec.heading}
              </a>
            ))}
          </div>
        </nav>
      )}

      {/* Sections */}
      {sections.map((sec) => (
        <section
          key={sec.id}
          id={`section-${sec.id}`}
          className="rounded-xl border border-border bg-card p-6 space-y-3 scroll-mt-6"
        >
          <h2 className="text-xl font-bold text-foreground border-b border-border pb-2">
            {sec.heading}
          </h2>
          <div className="space-y-3">
            {sec.body.trim() ? (
              renderBody(sec.body)
            ) : (
              <p className="text-sm text-muted-foreground italic">No content in this section yet.</p>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
