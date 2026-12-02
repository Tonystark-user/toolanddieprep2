// ─────────────────────────────────────────────────────────────────────────────
// Unit tests for core schemas, Pass 0 text extraction/cleaning, and Pass 1 merge.
// Run with: node --experimental-strip-types --test src/lib/__tests__/pipeline.test.ts
// ─────────────────────────────────────────────────────────────────────────────
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SubjectSchema,
  TopicSchema,
  QuestionSchema,
  DraftQuestionSchema,
  AdminJobSchema,
} from "../schemas.ts";
import { extractText } from "../pipeline/pass0.ts";

describe("Zod Schemas", () => {
  it("validates a valid Question document", () => {
    const valid = {
      id: "q1",
      question: "How is die clearance calculated for mild steel?",
      answer: ["Clearance per side is typically 5-8% of stock thickness."],
      keyTip: "Always match clearance to material shear strength.",
      formula: "c = k * t",
      example: "For 2 mm mild steel with k=0.06, clearance is 0.12 mm per side.",
      difficulty: "Intermediate",
      roles: ["Tool & Die Engineer", "Tool Design Engineer"],
      subject: "Press Tool Design",
      subjectId: "subj-1",
      topic: "Blanking & Piercing",
      topicId: "top-1",
      subtopic: "Die Clearance",
      sourceReferences: ["Semester-III/Press tool .pdf p.12"],
      diagramUrl: null,
      diagramPrompt: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      publishedAt: Date.now(),
    };
    const res = QuestionSchema.safeParse(valid);
    assert.equal(res.success, true);
  });

  it("rejects Question with invalid difficulty or empty answer", () => {
    const res = QuestionSchema.safeParse({
      id: "q2",
      question: "Test?",
      answer: [],
      difficulty: "Expert",
    });
    assert.equal(res.success, false);
  });

  it("validates Subject, Topic, DraftQuestion, and AdminJob schemas", () => {
    const now = Date.now();
    assert.equal(
      SubjectSchema.safeParse({
        id: "s1",
        name: "Press Tools",
        description: "Sheet metal dies",
        topicCount: 1,
        questionCount: 5,
        createdAt: now,
        updatedAt: now,
      }).success,
      true,
    );
    assert.equal(
      TopicSchema.safeParse({
        id: "t1",
        subjectId: "s1",
        name: "Blanking",
        subtopics: ["Clearance"],
        questionCount: 5,
        createdAt: now,
        updatedAt: now,
      }).success,
      true,
    );
    assert.equal(
      DraftQuestionSchema.safeParse({
        id: "d1",
        question: "What is shear on a punch?",
        answer: ["Angled cutting face to reduce blanking force."],
        keyTip: "Apply shear to punch for piercing, die for blanking.",
        formula: null,
        example: "1.5 mm shear on a 50 mm piercing punch.",
        difficulty: "Beginner",
        roles: ["Tool Design Engineer"],
        subject: "Press Tools",
        subjectId: "",
        topic: "Blanking",
        topicId: "",
        subtopic: "Shear",
        sourceReferences: ["PRESS TOOL NOTES.pdf p.4"],
        diagramUrl: null,
        diagramPrompt: null,
        createdAt: now,
        updatedAt: now,
        status: "pending_review",
      }).success,
      true,
    );
    assert.equal(
      AdminJobSchema.safeParse({
        id: "j1",
        type: "pass0",
        status: "pending",
        createdAt: now,
        updatedAt: now,
        totalSteps: 3,
        completedSteps: 0,
      }).success,
      true,
    );
  });
});

describe("Pass 0 local extraction", () => {
  it("extracts and cleans .txt files and detects SHA-256 duplicates", async () => {
    const sample = [
      "Header Line\n1\nIntro text.",
      "Header Line\n2\nPunch clearance is 6%.\n\nPunch clearance is 6%.",
      "Header Line\n3\nDie life depends on alignment.",
    ].join("\f");
    const buf = Buffer.from(sample, "utf-8");
    const seen = new Set<string>();

    const first = await extractText(buf, "Semester-III/notes.txt", seen);
    assert.equal(first.status, "ok");
    assert.equal(first.semesterFolder, "Semester-III");
    assert.ok(first.sha256);
    assert.ok(first.text?.includes("Punch clearance is 6%."));
    assert.ok(!first.text?.includes("Header Line"));

    seen.add(first.sha256!);
    const dup = await extractText(buf, "copy.txt", seen);
    assert.equal(dup.status, "duplicate");
  });

  it("reports empty .txt files and unsupported extensions instead of skipping silently", async () => {
    const empty = await extractText(Buffer.from("   \n "), "empty.txt", new Set());
    assert.equal(empty.status, "empty");

    const img = await extractText(Buffer.from("binary"), "photo.jpg", new Set());
    assert.equal(img.status, "skipped");
    assert.ok(img.reason?.includes("Unsupported"));
  });
});
