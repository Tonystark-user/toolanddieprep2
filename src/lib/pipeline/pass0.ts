// ─────────────────────────────────────────────────────────────────────────────
// Pass 0 – local text extraction + cleaning utility
// SERVER-SIDE ONLY. Never import from client components.
// Rules:
//   • Never send raw PDFs to Gemini.
//   • Record every file result with a status and reason.
// ─────────────────────────────────────────────────────────────────────────────
import crypto from "crypto";
import path from "path";

// ── Types ─────────────────────────────────────────────────────────────────────

export type FileExtractionResult = {
  path: string;
  status: "ok" | "empty" | "scanned" | "corrupted" | "protected" | "duplicate" | "skipped";
  reason?: string;
  sha256?: string;
  pageCount?: number;
  /** Cleaned text – only present when status === "ok" */
  text?: string;
  filename: string;
  /** e.g. "Semester-III" or undefined for standalone files */
  semesterFolder?: string;
};

// ── SHA-256 ───────────────────────────────────────────────────────────────────

function computeSha256(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

// ── Semester detection ────────────────────────────────────────────────────────

function detectSemester(filePath: string): string | undefined {
  const match = filePath.match(/semester[-\s]?(I{1,3}|IV|V?I{0,3})/i);
  if (!match) return undefined;
  // Normalise to "Semester-III" style
  return `Semester-${match[1].toUpperCase()}`;
}

// ── Text cleaning ─────────────────────────────────────────────────────────────

/**
 * Remove lines that appear on more than 30% of pages (likely headers/footers).
 * Pages are split by form-feed character \f.
 */
function stripRepeatedHeadersFooters(text: string): string {
  const pages = text.split("\f");
  if (pages.length < 3) return text;

  // Count line occurrences across pages
  const lineFreq = new Map<string, number>();
  for (const page of pages) {
    const unique = new Set(
      page
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l.length > 0),
    );
    for (const line of unique) {
      lineFreq.set(line, (lineFreq.get(line) ?? 0) + 1);
    }
  }

  const threshold = Math.max(2, pages.length * 0.3);
  const repeatedLines = new Set<string>(
    [...lineFreq.entries()]
      .filter(([, count]) => count >= threshold)
      .map(([line]) => line),
  );

  if (repeatedLines.size === 0) return text;

  return pages
    .map((page) =>
      page
        .split("\n")
        .filter((l) => !repeatedLines.has(l.trim()))
        .join("\n"),
    )
    .join("\f");
}

/** Remove standalone page-number lines. */
function removePageNumbers(text: string): string {
  return text
    .split("\n")
    .filter((l) => !/^\s*\d+\s*$/.test(l))
    .join("\n");
}

/** Deduplicate consecutive identical paragraphs (separated by blank lines). */
function deduplicateParagraphs(text: string): string {
  const paragraphs = text.split(/\n{2,}/);
  const result: string[] = [];
  let prev = "";
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (trimmed && trimmed !== prev) {
      result.push(trimmed);
      prev = trimmed;
    }
  }
  return result.join("\n\n");
}

/** Collapse multiple blank lines to one and trim. */
function normalizeWhitespace(text: string): string {
  return text.replace(/\n{3,}/g, "\n\n").trim();
}

function cleanText(rawText: string, filename: string): string {
  let t = rawText;
  t = stripRepeatedHeadersFooters(t);
  t = removePageNumbers(t);
  t = deduplicateParagraphs(t);
  t = normalizeWhitespace(t);
  // Prepend source metadata comment
  return `[Source: ${filename}]\n\n${t}`;
}

// ── PDF extraction ────────────────────────────────────────────────────────────

async function extractPdf(
  buffer: Buffer,
): Promise<{ text: string; pageCount: number } | { error: string; kind: "protected" | "corrupted" | "empty" | "scanned" }> {
  // Dynamic import to keep the module server-safe and avoid bundler issues
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const pdfParse = (await import("pdf-parse")).default;

  let result: { text: string; numpages: number };
  try {
    result = await pdfParse(buffer);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/encrypt|password|protect/i.test(msg)) {
      return { error: "Password-protected PDF", kind: "protected" };
    }
    return { error: `PDF parse error: ${msg}`, kind: "corrupted" };
  }

  const pageCount = result.numpages ?? 1;
  const rawText = result.text ?? "";

  if (!rawText || rawText.trim().length === 0) {
    return { error: "No text content found", kind: "empty" };
  }

  // Scanned-PDF heuristic: very few words relative to page count
  const wordCount = rawText.trim().split(/\s+/).length;
  if (wordCount < 50 && pageCount > 3) {
    return {
      error: "Likely scanned PDF – OCR needed",
      kind: "scanned",
    };
  }

  return { text: rawText, pageCount };
}

// ── DOCX / DOC / TXT extraction ───────────────────────────────────────────────

async function extractDocx(buffer: Buffer): Promise<string> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ buffer });
  return result.value;
}

// ── Main export ───────────────────────────────────────────────────────────────

/**
 * Extract and clean text from a file buffer.
 *
 * @param buffer           Raw file bytes.
 * @param filename         Original filename (with extension).
 * @param existingSha256Set SHA-256 hashes of files already processed in this job.
 */
export async function extractText(
  buffer: Buffer,
  filename: string,
  existingSha256Set: Set<string>,
): Promise<FileExtractionResult> {
  const ext = path.extname(filename).toLowerCase();
  const semesterFolder = detectSemester(filename);

  // ── SHA-256 dedup ──────────────────────────────────────────────────────────
  const sha256 = computeSha256(buffer);
  if (existingSha256Set.has(sha256)) {
    return {
      path: filename,
      status: "duplicate",
      reason: "File content already processed (identical SHA-256)",
      sha256,
      filename,
      semesterFolder,
    };
  }

  // ── Dispatch by extension ──────────────────────────────────────────────────
  if (ext === ".pdf") {
    const pdfResult = await extractPdf(buffer);

    if ("error" in pdfResult) {
      return {
        path: filename,
        status: pdfResult.kind,
        reason: pdfResult.error,
        sha256,
        filename,
        semesterFolder,
      };
    }

    const cleanedText = cleanText(pdfResult.text, filename);
    return {
      path: filename,
      status: "ok",
      sha256,
      pageCount: pdfResult.pageCount,
      text: cleanedText,
      filename,
      semesterFolder,
    };
  }

  if (ext === ".docx" || ext === ".doc") {
    let rawText: string;
    try {
      rawText = await extractDocx(buffer);
    } catch (err: unknown) {
      return {
        path: filename,
        status: "corrupted",
        reason: `DOCX parse error: ${err instanceof Error ? err.message : String(err)}`,
        sha256,
        filename,
        semesterFolder,
      };
    }

    if (!rawText || rawText.trim().length === 0) {
      return {
        path: filename,
        status: "empty",
        reason: "No text content found",
        sha256,
        filename,
        semesterFolder,
      };
    }

    return {
      path: filename,
      status: "ok",
      sha256,
      text: cleanText(rawText, filename),
      filename,
      semesterFolder,
    };
  }

  if (ext === ".txt") {
    const rawText = buffer.toString("utf-8");
    if (!rawText || rawText.trim().length === 0) {
      return {
        path: filename,
        status: "empty",
        reason: "Empty text file",
        sha256,
        filename,
        semesterFolder,
      };
    }
    return {
      path: filename,
      status: "ok",
      sha256,
      text: cleanText(rawText, filename),
      filename,
      semesterFolder,
    };
  }

  return {
    path: filename,
    status: "skipped",
    reason: `Unsupported file type: ${ext || "(no extension)"}`,
    sha256,
    filename,
    semesterFolder,
  };
}
