// ─────────────────────────────────────────────────────────────────────────────
// Direct Document Extractor – extracts raw text page-by-page without AI.
// SERVER-SIDE ONLY.
// ─────────────────────────────────────────────────────────────────────────────
import path from "path";
import type { DocumentPage } from "@/lib/schemas";

const PAGE_MARKER = "\n<<<__TOOLDIE_PAGE_BREAK__>>>\n";
// Keep total text well below Firestore's 1 MB document limit.
const MAX_TOTAL_TEXT_BYTES = 750_000;

export interface DirectExtractionSuccess {
  ok:        true;
  title:     string;
  filename:  string;
  fileType:  string;
  pageCount: number;
  preview:   string;
  truncated: boolean;
  pages:     DocumentPage[];
}

export interface DirectExtractionFailure {
  ok:       false;
  filename: string;
  error:    string;
}

export type DirectExtractionResult = DirectExtractionSuccess | DirectExtractionFailure;

function titleFromFilename(filename: string): string {
  const base = path.basename(filename, path.extname(filename));
  return base.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim() || filename;
}

function cleanPageText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function enforceSizeLimit(pages: DocumentPage[]): { pages: DocumentPage[]; truncated: boolean } {
  let totalBytes = 0;
  const kept: DocumentPage[] = [];
  for (const page of pages) {
    const bytes = Buffer.byteLength(page.text, "utf8");
    if (totalBytes + bytes > MAX_TOTAL_TEXT_BYTES && kept.length > 0) {
      return { pages: kept, truncated: true };
    }
    kept.push(page);
    totalBytes += bytes;
  }
  return { pages: kept, truncated: false };
}

function buildPreview(pages: DocumentPage[]): string {
  const firstNonEmpty = pages.find((p) => p.text.length > 0)?.text ?? "";
  if (firstNonEmpty.length <= 220) return firstNonEmpty;
  return `${firstNonEmpty.slice(0, 220).trim()}…`;
}

export async function extractDirectDocument(
  buffer: Buffer,
  filename: string,
  customTitle?: string,
): Promise<DirectExtractionResult> {
  const ext = path.extname(filename).toLowerCase();
  const title = customTitle?.trim() || titleFromFilename(filename);

  if (ext === ".pdf") {
    const pdfParse = (await import("pdf-parse")).default;
    let parsed: { text: string; numpages: number };

    try {
      // Custom pagerender inserts a reliable delimiter between pages
      parsed = await pdfParse(buffer, {
        pagerender: async (pageData: { getTextContent: () => Promise<{ items: Array<{ str: string; hasEOL?: boolean }> }> }) => {
          const textContent = await pageData.getTextContent();
          let lastY: number | undefined;
          let text = "";
          for (const item of textContent.items as Array<{ str: string; transform?: number[] }>) {
            const y = item.transform?.[5];
            if (lastY !== undefined && y !== undefined && Math.abs(lastY - y) > 2) {
              text += "\n";
            }
            text += item.str;
            if (y !== undefined) lastY = y;
          }
          return `${text}${PAGE_MARKER}`;
        },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/encrypt|password|protect/i.test(msg)) {
        return { ok: false, filename, error: "Password-protected PDF cannot be read." };
      }
      return { ok: false, filename, error: `Could not read PDF: ${msg}` };
    }

    const rawChunks = (parsed.text ?? "").split(PAGE_MARKER);
    const pages: DocumentPage[] = [];
    rawChunks.forEach((chunk, idx) => {
      const cleaned = cleanPageText(chunk);
      if (cleaned.length > 0) {
        pages.push({ pageNumber: idx + 1, text: cleaned });
      }
    });

    if (pages.length === 0) {
      return {
        ok: false,
        filename,
        error: "No readable text found in this PDF (it may be a scanned image PDF).",
      };
    }

    const bounded = enforceSizeLimit(pages);
    return {
      ok:        true,
      title,
      filename,
      fileType:  ext,
      pageCount: parsed.numpages || pages.length,
      preview:   buildPreview(bounded.pages),
      truncated: bounded.truncated,
      pages:     bounded.pages,
    };
  }

  if (ext === ".docx" || ext === ".doc") {
    try {
      const mammoth = await import("mammoth");
      const result = await mammoth.extractRawText({ buffer });
      const cleaned = cleanPageText(result.value ?? "");
      if (!cleaned) {
        return { ok: false, filename, error: "Document has no readable text." };
      }
      const bounded = enforceSizeLimit([{ pageNumber: 1, text: cleaned }]);
      return {
        ok:        true,
        title,
        filename,
        fileType:  ext,
        pageCount: 1,
        preview:   buildPreview(bounded.pages),
        truncated: bounded.truncated,
        pages:     bounded.pages,
      };
    } catch (err: unknown) {
      return {
        ok: false,
        filename,
        error: `Could not read document: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  if (ext === ".txt") {
    const cleaned = cleanPageText(buffer.toString("utf-8"));
    if (!cleaned) {
      return { ok: false, filename, error: "Text file is empty." };
    }
    const bounded = enforceSizeLimit([{ pageNumber: 1, text: cleaned }]);
    return {
      ok:        true,
      title,
      filename,
      fileType:  ext,
      pageCount: 1,
      preview:   buildPreview(bounded.pages),
      truncated: bounded.truncated,
      pages:     bounded.pages,
    };
  }

  return {
    ok: false,
    filename,
    error: `Unsupported file type "${ext || "unknown"}". Please upload PDF, DOCX, or TXT.`,
  };
}
