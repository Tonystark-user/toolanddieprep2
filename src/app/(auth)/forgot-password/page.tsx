// ─────────────────────────────────────────────────────────────────────────────
// /forgot-password  –  Firebase password reset email
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useState }  from "react";
import Link          from "next/link";
import { useAuth }   from "@/contexts/AuthContext";
import toast         from "react-hot-toast";
import { z }         from "zod";

const Schema = z.object({ email: z.string().email("Enter a valid email address") });

export default function ForgotPasswordPage() {
  const { resetPassword } = useAuth();
  const [email,   setEmail]   = useState("");
  const [error,   setError]   = useState("");
  const [loading, setLoading] = useState(false);
  const [sent,    setSent]    = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const result = Schema.safeParse({ email });
    if (!result.success) {
      setError(result.error.flatten().fieldErrors.email?.[0] ?? "Invalid email");
      return;
    }

    setLoading(true);
    try {
      await resetPassword(email);
      setSent(true);
      toast.success("Reset email sent! Check your inbox.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to send reset email.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <span className="text-2xl font-bold text-primary">ToolDiePrep</span>
        </div>

        <div className="rounded-xl border border-border bg-card p-8 shadow-xl shadow-black/20">
          <h1 className="text-xl font-semibold mb-2">Reset your password</h1>
          <p className="text-sm text-muted-foreground mb-6">
            Enter the email address associated with your account and we&apos;ll send you a reset link.
          </p>

          {sent ? (
            <div className="rounded-lg bg-primary/10 border border-primary/30 p-4 text-sm text-primary">
              Reset email sent to <strong>{email}</strong>. Check your inbox (and spam folder).
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1" htmlFor="email">
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={`w-full rounded-lg border bg-input px-3 py-2 text-sm
                    focus:outline-none focus:ring-2 focus:ring-ring
                    ${error ? "border-destructive" : "border-border"}`}
                />
                {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-primary text-primary-foreground py-2 text-sm
                  font-medium transition hover:opacity-90 disabled:opacity-50"
              >
                {loading ? "Sending…" : "Send reset link"}
              </button>
            </form>
          )}

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Remember your password?{" "}
            <Link href="/login" className="text-primary hover:underline font-medium">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

