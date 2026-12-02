// ─────────────────────────────────────────────────────────────────────────────
// /admin/subjects/[subjectId]  –  Upload / Update HTML file for a subject
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  Upload,
  FileCode2,
  ExternalLink,
  Loader2,
  Save,
  CheckCircle2,
} from "lucide-react";
import type { Subject } from "@/lib/schemas";
import { authFetch } from "@/lib/firebase/auth-fetch";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

export default function SubjectHtmlUploadPage() {
  const params = useParams<{ subjectId: string }>();
  const subjectId = params?.subjectId;
  const { getIdToken } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [htmlContent, setHtmlContent] = useState<string>("");
  const [htmlFilename, setHtmlFilename] = useState<string>("");

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [savingMeta, setSavingMeta] = useState(false);
  const [uploadingHtml, setUploadingHtml] = useState(false);

  const loadSubject = useCallback(async () => {
    if (!subjectId) return;
    setLoading(true);
    try {
      const res = await authFetch("/api/subjects");
      if (!res.ok) throw new Error("Failed to load subjects");
      const data = await res.json();
      const found: Subject | undefined = (data.subjects ?? []).find(
        (s: Subject) => s.id === subjectId,
      );
      if (!found) {
        setNotFound(true);
        return;
      }
      setName(found.name);
      setDescription(found.description);
      setHtmlContent(found.htmlContent ?? "");
      setHtmlFilename(found.htmlFilename ?? "");
    } catch {
      toast.error("Could not load subject.");
    } finally {
      setLoading(false);
    }
  }, [subjectId]);

  useEffect(() => {
    loadSubject();
  }, [loadSubject]);

  const handleFilePick = (file: File | undefined) => {
    if (!file) return;
    if (!/\.(html?|HTML?)$/.test(file.name)) {
      toast.error("Please select an .html or .htm file.");
      return;
    }
    setSelectedFile(file);
  };

  const handleUploadHtml = async () => {
    if (!selectedFile) return;
    setUploadingHtml(true);
    try {
      const text = await selectedFile.text();
      if (!text.trim()) {
        throw new Error("The selected HTML file is empty.");
      }

      const token = await getIdToken();
      const res = await fetch(`/api/admin/subjects/${subjectId}`, {
        method:  "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization:  `Bearer ${token}`,
        },
        body: JSON.stringify({
          htmlContent:  text,
          htmlFilename: selectedFile.name,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Upload failed");

      setHtmlContent(text);
      setHtmlFilename(selectedFile.name);
      setSelectedFile(null);
      toast.success(`Updated HTML for "${name}"!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload HTML");
    } finally {
      setUploadingHtml(false);
    }
  };

  const handleSaveDetails = async () => {
    if (!name.trim()) {
      toast.error("Subject name is required.");
      return;
    }
    setSavingMeta(true);
    try {
      const token = await getIdToken();
      const res = await fetch(`/api/admin/subjects/${subjectId}`, {
        method:  "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization:  `Bearer ${token}`,
        },
        body: JSON.stringify({
          name:        name.trim(),
          description: description.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Save failed");
      toast.success("Subject details saved!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save details");
    } finally {
      setSavingMeta(false);
    }
  };

  if (loading) {
    return <div className="max-w-4xl mx-auto p-6 text-sm text-muted-foreground">Loading subject…</div>;
  }

  if (notFound) {
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <Link href="/admin/subjects" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft size={16} /> Back to Subjects
        </Link>
        <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Subject not found.
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            href="/admin/subjects"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground mb-1"
          >
            <ArrowLeft size={14} /> Back to Subjects
          </Link>
          <h1 className="text-2xl font-bold">{name || "Subject"}</h1>
        </div>

        <Link
          href={`/subjects/${subjectId}`}
          target="_blank"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3.5 py-2 text-xs font-medium hover:bg-secondary transition"
        >
          View Live Page <ExternalLink size={13} />
        </Link>
      </div>

      {/* Subject Details */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Subject Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-border bg-input px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">
              Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-border bg-input px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={handleSaveDetails}
          disabled={savingMeta}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3.5 py-1.5 text-xs font-medium hover:bg-secondary disabled:opacity-50 transition"
        >
          {savingMeta ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
          Save Name / Description
        </button>
      </section>

      {/* HTML Upload / Update */}
      <section className="rounded-xl border border-border bg-card p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <FileCode2 size={18} className="text-primary" />
            {htmlContent ? "Update HTML File" : "Upload HTML File"}
          </h2>

          {htmlContent && (
            <span className="inline-flex items-center gap-1.5 text-xs text-green-400">
              <CheckCircle2 size={14} />
              Active: {htmlFilename || "index.html"} ({formatBytes(new Blob([htmlContent]).size)})
            </span>
          )}
        </div>

        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFilePick(e.dataTransfer.files?.[0]);
          }}
          className="border-2 border-dashed border-border hover:border-primary/60 rounded-xl p-8 text-center cursor-pointer transition bg-background/40"
        >
          <Upload className="mx-auto h-8 w-8 text-primary mb-2" />
          <p className="text-sm font-medium">
            {selectedFile
              ? `Selected: ${selectedFile.name} (${formatBytes(selectedFile.size)})`
              : "Click to select an .html file (or drag & drop here)"}
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Uploading a new HTML file replaces the current webpage for this subject.
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".html,.htm,text/html"
            className="hidden"
            onChange={(e) => {
              handleFilePick(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>

        <button
          type="button"
          onClick={handleUploadHtml}
          disabled={!selectedFile || uploadingHtml}
          className="inline-flex items-center gap-2 rounded-lg bg-primary text-primary-foreground px-5 py-2.5 text-sm font-medium hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition"
        >
          {uploadingHtml ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              Uploading HTML…
            </>
          ) : (
            <>
              <Upload size={16} />
              {htmlContent ? "Update Subject HTML" : "Upload HTML to Subject"}
            </>
          )}
        </button>
      </section>

      {/* Live Preview */}
      {htmlContent && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground">Live Preview</h2>
          <iframe
            srcDoc={htmlContent}
            title={`${name} preview`}
            sandbox="allow-scripts"
            className="w-full h-[600px] rounded-xl border border-border bg-background"
          />
        </section>
      )}
    </div>
  );
}
