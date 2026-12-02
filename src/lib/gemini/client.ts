// ─────────────────────────────────────────────────────────────────────────────
// Gemini API client  –  SERVER-SIDE ONLY
// Instantiate once; reuse across server actions and API routes.
// ─────────────────────────────────────────────────────────────────────────────
import { GoogleGenerativeAI } from "@google/generative-ai";

/** Lazily instantiated so `next build` doesn't fail when env vars aren't set at build time. */
function getGenAI(): GoogleGenerativeAI {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error("GEMINI_API_KEY is not set. Add it to .env.local (server-side only).");
  }
  return new GoogleGenerativeAI(key);
}

export const genAI = new Proxy({} as GoogleGenerativeAI, {
  get(_target, prop) {
    return Reflect.get(getGenAI(), prop);
  },
});

/** Default text model (Pass 1 & 2). Falls back to gemini-2.5-flash. */
export const TEXT_MODEL  = process.env.GEMINI_TEXT_MODEL  ?? "gemini-2.5-flash";

/** Image generation model (Phase 5). Empty string = not configured. */
export const IMAGE_MODEL = process.env.GEMINI_IMAGE_MODEL ?? "";

/**
 * Returns a GenerativeModel pre-configured for JSON-only output.
 * Used in Pass 1 and Pass 2 pipeline steps.
 */
export function getTextModel() {
  return genAI.getGenerativeModel({
    model: TEXT_MODEL,
    generationConfig: {
      responseMimeType: "application/json",
    },
  });
}

/**
 * Returns a GenerativeModel for free-form text (correction prompts, summaries).
 */
export function getTextModelFreeform() {
  return genAI.getGenerativeModel({ model: TEXT_MODEL });
}

