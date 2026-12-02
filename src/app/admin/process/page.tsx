// ─────────────────────────────────────────────────────────────────────────────
// /admin/process  –  Pass 1 + Pass 2 pipeline UI (Phase 4)
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth }  from "@/contexts/AuthContext";
import toast        from "react-hot-toast";
import {
  FlaskConical, ChevronRight, CheckCircle2, Loader2,
  AlertTriangle, RefreshCw, BookOpen
} from "lucide-react";
import Link from "next/link";

interface JobDoc {
  id: string; type: string; status: string;
  totalSteps: number; completedSteps: number;
  currentStep?: string; error?: string;
  createdAt: number; pass0JobId?: string; pass1JobId?: string;
}

export default function ProcessPage() {
  const { getIdToken }                       = useAuth();
  const [jobs, setJobs]                      = useState<JobDoc[]>([]);
  const [loading, setLoading]                = useState(false);
  const [runningJobId, setRunningJobId]      = useState<string | null>(null);
  const [runningType, setRunningType]        = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    const token = await getIdToken();
    const res   = await fetch("/api/admin/jobs", { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) { const d = await res.json(); setJobs(d.jobs ?? []); }
  }, [getIdToken]);

  useEffect(() => { loadJobs(); }, [loadJobs]);

  useEffect(() => {
    if (!runningJobId) return;
    const id = setInterval(async () => {
      const token = await getIdToken();
      const res   = await fetch(`/api/admin/jobs/${runningJobId}`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const data = await res.json();
        setJobs((prev) => prev.map((j) => j.id === runningJobId ? { ...j, ...data.job } : j));
        if (data.job?.status === "completed" || data.job?.status === "failed") {
          setRunningJobId(null); setRunningType(null); setLoading(false);
          if (data.job.status === "completed") toast.success(`${runningType === "pass1" ? "Pass 1" : "Pass 2"} completed!`);
          else toast.error(`Job failed: ${data.job.error}`);
          loadJobs();
        }
      }
    }, 2500);
    return () => clearInterval(id);
  }, [runningJobId, runningType, getIdToken, loadJobs]);

  async function runJobSteps(jobId: string, type: "pass1" | "pass2", pass0JobId?: string, pass1JobId?: string) {
    setLoading(true); setRunningJobId(jobId); setRunningType(type);
    let batchIndex = 0; let done = false;
    while (!done) {
      try {
        const token = await getIdToken();
        const body: Record<string, unknown> = { batchIndex };
        if (pass0JobId) body.pass0JobId = pass0JobId;
        if (pass1JobId) body.pass1JobId = pass1JobId;
        const res = await fetch(`/api/admin/jobs/${jobId}/step`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        done = data.done; batchIndex++;
        setJobs((prev) => prev.map((j) => j.id === jobId ? { ...j, completedSteps: batchIndex } : j));
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Step failed");
        setLoading(false); setRunningJobId(null); return;
      }
    }
  }

  async function startPass1() {
    const pass0Job = jobs.find((j) => j.type === "pass0" && j.status === "completed");
    if (!pass0Job) { toast.error("No completed Pass 0 job found."); return; }
    const token = await getIdToken();
    const res = await fetch("/api/admin/pass1/start", {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ pass0JobId: pass0Job.id }),
    });
    const data = await res.json();
    if (!res.ok) { toast.error(data.error); return; }
    toast.success("Pass 1 started"); await loadJobs();
    await runJobSteps(data.jobId, "pass1", pass0Job.id);
  }

  async function startPass2() {
    const pass1Job = jobs.find((j) => j.type === "pass1" && j.status === "completed");
    const pass0Job = jobs.find((j) => j.type === "pass0" && j.status === "completed");
    if (!pass1Job || !pass0Job) { toast.error("Need completed Pass 0 AND Pass 1."); return; }
    const token = await getIdToken();
    const res = await fetch("/api/admin/pass2/start", {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ pass0JobId: pass0Job.id, pass1JobId: pass1Job.id }),
    });
    const data = await res.json();
    if (!res.ok) { toast.error(data.error); return; }
    toast.success("Pass 2 started"); await loadJobs();
    await runJobSteps(data.jobId, "pass2", pass0Job.id, pass1Job.id);
  }

  const pass0Completed = jobs.some((j) => j.type === "pass0" && j.status === "completed");
  const pass1Completed = jobs.some((j) => j.type === "pass1" && j.status === "completed");
  const pass2Completed = jobs.some((j) => j.type === "pass2" && j.status === "completed");
  const statusColor: Record<string, string> = { pending:"text-gray-400", running:"text-blue-400", completed:"text-green-400", failed:"text-red-400", paused:"text-yellow-400" };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Process Pipeline</h1>
        <p className="text-muted-foreground text-sm mt-1">Run Pass 1 (outline) and Pass 2 (questions) on uploaded files.</p>
      </div>

      <div className="flex items-center gap-2 flex-wrap text-sm">
        {["Upload & Pass 0","Pass 1: Outline","Pass 2: Questions","Review","Publish"].map((step, i) => (
          <div key={step} className="flex items-center gap-2">
            <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border
              ${i===1&&pass0Completed&&!pass1Completed?"border-primary/60 text-primary bg-primary/10":
                i===2&&pass1Completed&&!pass2Completed?"border-primary/60 text-primary bg-primary/10":
                "border-border text-muted-foreground"}`}>
              <span>{i+1}</span><span>{step}</span>
            </div>
            {i<4&&<ChevronRight size={14} className="text-muted-foreground"/>}
          </div>
        ))}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center"><FlaskConical size={20} className="text-primary"/></div>
            <div><h3 className="font-semibold">Pass 1 – Outline Extraction</h3><p className="text-xs text-muted-foreground">Gemini extracts Subject › Topic › Subtopic hierarchy</p></div>
          </div>
          {!pass0Completed&&<p className="text-xs text-yellow-400 flex items-center gap-1"><AlertTriangle size={12}/>Complete Upload (Pass 0) first.</p>}
          {pass1Completed&&<p className="text-xs text-green-400 flex items-center gap-1"><CheckCircle2 size={12}/>Outline extracted successfully.</p>}
          <button onClick={startPass1} disabled={!pass0Completed||loading}
            className="w-full py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 disabled:opacity-40 flex items-center justify-center gap-2">
            {loading&&runningType==="pass1"&&<Loader2 size={14} className="animate-spin"/>}
            {pass1Completed?"Re-run Pass 1":"Start Pass 1"}
          </button>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center"><BookOpen size={20} className="text-primary"/></div>
            <div><h3 className="font-semibold">Pass 2 – Question Generation</h3><p className="text-xs text-muted-foreground">Gemini generates questions from the outline</p></div>
          </div>
          {!pass1Completed&&<p className="text-xs text-yellow-400 flex items-center gap-1"><AlertTriangle size={12}/>Complete Pass 1 first.</p>}
          {pass2Completed&&<p className="text-xs text-green-400 flex items-center gap-1"><CheckCircle2 size={12}/>Questions generated – go to Review Queue.</p>}
          <button onClick={startPass2} disabled={!pass1Completed||loading}
            className="w-full py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:opacity-90 disabled:opacity-40 flex items-center justify-center gap-2">
            {loading&&runningType==="pass2"&&<Loader2 size={14} className="animate-spin"/>}
            {pass2Completed?"Re-generate Questions":"Start Pass 2"}
          </button>
        </div>
      </div>

      {pass2Completed&&(
        <div className="rounded-xl border border-green-500/30 bg-green-500/10 p-4 flex items-center justify-between">
          <p className="text-green-400 text-sm">✅ Questions generated. Review and approve them before publishing.</p>
          <Link href="/admin/review" className="px-4 py-2 rounded-lg bg-green-500/20 text-green-400 hover:bg-green-500/30 text-sm ml-4">Go to Review →</Link>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-sm">Recent Jobs</h2>
          <button onClick={loadJobs} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"><RefreshCw size={12}/>Refresh</button>
        </div>
        <div className="space-y-2">
          {jobs.length===0?(
            <p className="text-sm text-muted-foreground text-center py-8">No jobs yet.</p>
          ):jobs.map((job)=>(
            <div key={job.id} className="rounded-lg border border-border bg-card p-3 flex items-center gap-3">
              <span className={`text-xs font-mono uppercase ${statusColor[job.status]??""}`}>{job.status}</span>
              <span className="text-xs text-muted-foreground font-mono bg-secondary px-2 py-0.5 rounded">{job.type}</span>
              <div className="flex-1 min-w-0"><p className="text-sm truncate">{job.currentStep||"–"}</p></div>
              {job.totalSteps>0&&<span className="text-xs text-muted-foreground shrink-0">{job.completedSteps}/{job.totalSteps}</span>}
              {job.error&&<span className="text-xs text-red-400 truncate max-w-[200px]" title={job.error}>{job.error.slice(0,60)}</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
