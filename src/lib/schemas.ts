// ─────────────────────────────────────────────────────────────────────────────
// Zod schemas – single source of truth for every Firestore document shape.
// Keep this file dependency-free (no Firebase imports) so it can be used
// on both client and server without bundling Admin SDK.
// ─────────────────────────────────────────────────────────────────────────────
import { z } from "zod";

// ── Enumerations ──────────────────────────────────────────────────────────────

export const DifficultySchema = z.enum(["Beginner", "Intermediate", "Advanced"]);
export type Difficulty = z.infer<typeof DifficultySchema>;

export const RoleSchema = z.enum([
  "Tool Design Engineer",
  "Tool & Die Engineer",
  "Design Engineer",
  "Manufacturing Engineer",
  "Production Engineer",
  "Quality Engineer",
  "CAD/CAM Engineer",
  "Mechanical Engineer",
]);
export type Role = z.infer<typeof RoleSchema>;

export const JobStatusSchema = z.enum([
  "pending",
  "running",
  "paused",
  "completed",
  "failed",
]);
export type JobStatus = z.infer<typeof JobStatusSchema>;

export const QuestionStatusSchema = z.enum([
  "draft",
  "pending_review",
  "approved",
  "rejected",
]);
export type QuestionStatus = z.infer<typeof QuestionStatusSchema>;

// ── Firestore Collections ─────────────────────────────────────────────────────

/** subjects/{subjectId} */
export const SubjectSectionSchema = z.object({
  id:      z.string(),
  heading: z.string().min(1),
  body:    z.string(),
});
export type SubjectSection = z.infer<typeof SubjectSectionSchema>;

export const SubjectSchema = z.object({
  id:            z.string(),
  name:          z.string().min(1),
  description:   z.string(),
  topicCount:    z.number().int().nonnegative(),
  questionCount: z.number().int().nonnegative(),
  htmlContent:   z.string().optional(),
  htmlFilename:  z.string().optional(),
  sections:      z.array(SubjectSectionSchema).optional(),
  createdAt:     z.number(), // epoch ms
  updatedAt:     z.number(),
});
export type Subject = z.infer<typeof SubjectSchema>;

/** topics/{topicId} */
export const TopicSchema = z.object({
  id:            z.string(),
  subjectId:     z.string(),
  name:          z.string().min(1),
  subtopics:     z.array(z.string()), // list of subtopic names (denormalised)
  questionCount: z.number().int().nonnegative(),
  createdAt:     z.number(),
  updatedAt:     z.number(),
});
export type Topic = z.infer<typeof TopicSchema>;

/** questions/{questionId}  (published) */
export const QuestionSchema = z.object({
  id:               z.string(),
  question:         z.string().min(1),
  answer:           z.array(z.string()).min(1),    // short bullet points
  keyTip:           z.string(),
  formula:          z.string().nullable(),
  example:          z.string(),                    // practical shop-floor example
  difficulty:       DifficultySchema,
  roles:            z.array(RoleSchema).min(1),
  subject:          z.string(),                    // subject name (denormalised)
  subjectId:        z.string(),
  topic:            z.string(),
  topicId:          z.string(),
  subtopic:         z.string(),
  sourceReferences: z.array(z.string()),           // e.g. ["Semester-III/unit5.pdf p.14"]
  diagramUrl:       z.string().nullable(),
  diagramPrompt:    z.string().nullable(),
  createdAt:        z.number(),
  updatedAt:        z.number(),
  publishedAt:      z.number(),
});
export type Question = z.infer<typeof QuestionSchema>;

/** draftQuestions/{draftId} */
export const DraftQuestionSchema = QuestionSchema.omit({
  publishedAt: true,
}).extend({
  status:        QuestionStatusSchema,
  reviewNotes:   z.string().optional(),
  flaggedFields: z.array(z.string()).optional(), // fields needing admin review
  publishedAt:   z.number().optional(),
});
export type DraftQuestion = z.infer<typeof DraftQuestionSchema>;

/** adminJobs/{jobId} */
export const AdminJobSchema = z.object({
  id:          z.string(),
  type:        z.enum(["pass0", "pass1", "pass2", "publish"]),
  status:      JobStatusSchema,
  createdAt:   z.number(),
  updatedAt:   z.number(),
  startedAt:   z.number().optional(),
  completedAt: z.number().optional(),
  error:       z.string().optional(),

  // Progress tracking for chunked execution
  totalSteps:     z.number().int().nonnegative(),
  completedSteps: z.number().int().nonnegative(),
  currentStep:    z.string().optional(), // human-readable step description

  // Input/output file references (Storage paths)
  sourceFiles:   z.array(z.string()).optional(),
  outputRef:     z.string().optional(),

  // Per-file results (Pass 0)
  fileResults:   z.array(z.object({
    path:    z.string(),
    status:  z.enum(["ok", "empty", "scanned", "corrupted", "protected", "duplicate", "skipped"]),
    reason:  z.string().optional(),
    sha256:  z.string().optional(),
    pageCount: z.number().optional(),
  })).optional(),

  // Retry metadata
  retryCount:  z.number().int().nonnegative().optional(),
  lastRetryAt: z.number().optional(),
});
export type AdminJob = z.infer<typeof AdminJobSchema>;

/** users/{uid} */
export const UserProfileSchema = z.object({
  uid:              z.string(),
  email:            z.string().email(),
  displayName:      z.string().optional(),
  photoUrl:         z.string().optional(),
  createdAt:        z.number(),
  lastLoginAt:      z.number(),
  lastStudiedSubjectId: z.string().optional(),
  progressPercent:  z.number().min(0).max(100),
  viewedCount:      z.number().int().nonnegative(),
  masteredCount:    z.number().int().nonnegative(),
  bookmarkedCount:  z.number().int().nonnegative(),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

/** users/{uid}/bookmarks/{questionId} */
export const BookmarkSchema = z.object({
  questionId: z.string(),
  createdAt:  z.number(),
});
export type Bookmark = z.infer<typeof BookmarkSchema>;

/** studyDocuments/{docId} – direct PDF/DOCX/TXT content (no AI summarization) */
export const DocumentPageSchema = z.object({
  pageNumber: z.number().int().positive(),
  text:       z.string(),
});
export type DocumentPage = z.infer<typeof DocumentPageSchema>;

export const StudyDocumentSchema = z.object({
  id:         z.string(),
  title:      z.string().min(1),
  filename:   z.string().min(1),
  category:   z.string().min(1),
  subjectId:  z.string().optional(),
  fileType:   z.string(),
  fileSize:   z.number().int().nonnegative(),
  pageCount:  z.number().int().nonnegative(),
  preview:    z.string(),
  truncated:  z.boolean().optional(),
  pages:      z.array(DocumentPageSchema),
  createdAt:  z.number(),
  updatedAt:  z.number(),
});
export type StudyDocument = z.infer<typeof StudyDocumentSchema>;

/** messages/{messageId} – user <-> admin comments & Q&A */
export const MessageReplySchema = z.object({
  id:         z.string(),
  authorName: z.string(),
  isAdmin:    z.boolean(),
  text:       z.string().min(1),
  createdAt:  z.number(),
});
export type MessageReply = z.infer<typeof MessageReplySchema>;

export const MessageThreadSchema = z.object({
  id:          z.string(),
  authorName:  z.string(),
  authorUid:   z.string().optional(),
  isAdmin:     z.boolean(),
  subjectName: z.string(),
  text:        z.string().min(1),
  replies:     z.array(MessageReplySchema),
  createdAt:   z.number(),
  updatedAt:   z.number(),
});
export type MessageThread = z.infer<typeof MessageThreadSchema>;

/** users/{uid}/progress/{questionId} */
export const ProgressEntrySchema = z.object({
  questionId:  z.string(),
  viewed:      z.boolean(),
  mastered:    z.boolean(),
  viewedAt:    z.number().optional(),
  masteredAt:  z.number().optional(),
});
export type ProgressEntry = z.infer<typeof ProgressEntrySchema>;

// ── API request/response schemas ──────────────────────────────────────────────

/** Body expected by POST /api/admin/jobs/[jobId]/step */
export const JobStepRequestSchema = z.object({
  jobId: z.string(),
  step:  z.number().int().nonnegative().optional(),
});

/** Body for POST /api/admin/review/[draftId] */
export const ReviewActionSchema = z.object({
  action:      z.enum(["approve", "reject", "update"]),
  reviewNotes: z.string().optional(),
  patch:       DraftQuestionSchema.partial().optional(),
});

