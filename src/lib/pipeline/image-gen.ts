// ─────────────────────────────────────────────────────────────────────────────
// Image generation  –  SERVER-SIDE ONLY
// Called from /api/admin/images/generate  (Phase 5)
//
// Uses Vertex AI Imagen via the Google AI SDK.
// If IMAGE_MODEL is blank or model returns an error, returns a typed ConfigError.
// ─────────────────────────────────────────────────────────────────────────────
import { genAI, IMAGE_MODEL } from "@/lib/gemini/client";
import { adminStorage }       from "@/lib/firebase/admin";

export type ImageGenResult =
  | { ok: true;  storagePath: string; imageUrl: string }
  | { ok: false; error: string; isConfigError: boolean };

/**
 * Generate a diagram for a question and save it to Firebase Storage.
 * @param questionId  Used as the Storage filename.
 * @param prompt      Diagram description (from draftQuestion.diagramPrompt).
 */
export async function generateDiagram(
  questionId: string,
  prompt:     string,
): Promise<ImageGenResult> {
  // ── Config check ────────────────────────────────────────────────────────────
  if (!IMAGE_MODEL) {
    return {
      ok:            false,
      error:         "GEMINI_IMAGE_MODEL is not configured. Set it in .env.local to enable diagram generation.",
      isConfigError: true,
    };
  }

  // ── Build the diagram prompt ─────────────────────────────────────────────────
  const fullPrompt = `
Technical engineering diagram for interview study material.
Style: white background, clean lines, labeled components, accurate proportions, no decorative elements.
No text watermarks. Black and white or simple color coding only.
Subject: ${prompt}
`.trim();

  try {
    // The Imagen model uses a different API path in the SDK.
    // @google/generative-ai exposes it via getGenerativeModel with the imagen model name.
    const model = genAI.getGenerativeModel({ model: IMAGE_MODEL });

    // generateImages is available on Imagen models
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response = await (model as any).generateImages({
      prompt:        fullPrompt,
      numberOfImages: 1,
      aspectRatio:   "1:1",
      safetyFilterLevel: "BLOCK_ONLY_HIGH",
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const imageData: string | undefined = response?.images?.[0]?.imageData;
    if (!imageData) {
      return { ok: false, error: "Imagen returned no image data.", isConfigError: false };
    }

    // imageData is base64
    const buffer = Buffer.from(imageData, "base64");

    // Upload to Storage
    const storagePath = `diagrams/${questionId}.png`;
    const bucket      = adminStorage.bucket();
    const file        = bucket.file(storagePath);

    await file.save(buffer, {
      contentType:  "image/png",
      resumable:    false,
      public:       true,
      metadata:     { cacheControl: "public, max-age=31536000" },
    });

    const imageUrl = `https://storage.googleapis.com/${bucket.name}/${storagePath}`;
    return { ok: true, storagePath, imageUrl };

  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);

    // Distinguish config/permission errors from transient errors
    const isConfigError =
      msg.includes("API_KEY") ||
      msg.includes("permission") ||
      msg.includes("not found") ||
      msg.includes("model") ||
      msg.includes("PERMISSION_DENIED");

    return { ok: false, error: msg, isConfigError };
  }
}

