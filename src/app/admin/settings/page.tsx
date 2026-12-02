"use client";

// ─────────────────────────────────────────────────────────────────────────────
// Admin Settings Page – dark-mode themed, shows non-secret env config
// ─────────────────────────────────────────────────────────────────────────────
import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Settings2, RefreshCw } from "lucide-react";

interface Settings {
  GEMINI_TEXT_MODEL:     string;
  GEMINI_IMAGE_MODEL:    string;
  TARGET_QUESTION_COUNT: string;
  PASS1_BATCH_SIZE:      string;
  PASS2_BATCH_SIZE:      string;
}

export default function SettingsPage() {
  const { getIdToken } = useAuth();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState<string | null>(null);

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await getIdToken();
      const res = await fetch("/api/admin/settings", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setSettings(await res.json() as Settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load settings");
    } finally {
      setLoading(false);
    }
  }, [getIdToken]);

  useEffect(() => { fetchSettings(); }, [fetchSettings]);

  const rows: { label: string; key: keyof Settings; desc: string }[] = [
    { label: "GEMINI_TEXT_MODEL",     key: "GEMINI_TEXT_MODEL",     desc: "Gemini model for outline extraction + question generation" },
    { label: "GEMINI_IMAGE_MODEL",    key: "GEMINI_IMAGE_MODEL",    desc: "Model for diagram generation (Vertex AI Imagen)" },
    { label: "TARGET_QUESTION_COUNT", key: "TARGET_QUESTION_COUNT", desc: "Total questions to generate across all subjects" },
    { label: "PASS1_BATCH_SIZE",      key: "PASS1_BATCH_SIZE",      desc: "Source text chunks per Gemini call (Pass 1)" },
    { label: "PASS2_BATCH_SIZE",      key: "PASS2_BATCH_SIZE",      desc: "Outline nodes per Gemini call (Pass 2)" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Settings</h1>
          <p className="text-muted-foreground text-sm mt-1">Non-secret environment configuration.</p>
        </div>
        <button onClick={fetchSettings} disabled={loading}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground disabled:opacity-40">
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
            <Settings2 size={20} className="text-primary" />
          </div>
          <div>
            <h2 className="font-semibold">Environment Configuration</h2>
            <p className="text-xs text-muted-foreground">
              Edit in <code className="font-mono bg-secondary px-1 rounded">.env.local</code> and restart the dev server.
            </p>
          </div>
        </div>

        {loading && <div className="text-sm text-muted-foreground animate-pulse py-4">Loading…</div>}

        {error && (
          <div className="rounded-lg bg-destructive/10 border border-destructive/30 p-3 text-sm text-destructive">
            {error}
          </div>
        )}

        {settings && (
          <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
            {rows.map(({ label, key, desc }) => (
              <div key={key} className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 p-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-mono text-primary">{label}</p>
                  <p className="text-xs text-muted-foreground">{desc}</p>
                </div>
                <div className="shrink-0 text-sm font-medium bg-secondary px-3 py-1 rounded-lg font-mono">
                  {settings[key] || "(not set)"}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-4 text-sm text-yellow-400">
        ⚠️ Never commit <code className="font-mono">.env.local</code> to version control.
        Secret keys (<code className="font-mono">GEMINI_API_KEY</code>,{" "}
        <code className="font-mono">FIREBASE_ADMIN_*</code>) are not shown here.
      </div>
    </div>
  );
}
