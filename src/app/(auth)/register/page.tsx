// ─────────────────────────────────────────────────────────────────────────────
// /register  –  Firebase email/password account creation
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useState }  from "react";
import { useRouter } from "next/navigation";
import Link          from "next/link";
import { useAuth }   from "@/contexts/AuthContext";
import toast         from "react-hot-toast";
import { z }         from "zod";

const RegisterSchema = z.object({
  displayName: z.string().min(2, "Name must be at least 2 characters"),
  email:       z.string().email("Enter a valid email address"),
  password:    z.string().min(8, "Password must be at least 8 characters"),
  confirm:     z.string(),
}).refine((d) => d.password === d.confirm, {
  message: "Passwords do not match",
  path:    ["confirm"],
});

type FieldErrors = {
  displayName?: string;
  email?: string;
  password?: string;
  confirm?: string;
};

export default function RegisterPage() {
  const { register, getIdToken } = useAuth();
  const router = useRouter();

  const [form,    setForm]    = useState({ displayName: "", email: "", password: "", confirm: "" });
  const [errors,  setErrors]  = useState<FieldErrors>({});
  const [loading, setLoading] = useState(false);

  function update(field: keyof typeof form) {
    return (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((prev) => ({ ...prev, [field]: e.target.value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});

    const result = RegisterSchema.safeParse(form);
    if (!result.success) {
      const fe = result.error.flatten().fieldErrors;
      setErrors({
        displayName: fe.displayName?.[0],
        email:       fe.email?.[0],
        password:    fe.password?.[0],
        confirm:     fe.confirm?.[0],
      });
      return;
    }

    setLoading(true);
    try {
      await register(form.email, form.password, form.displayName);

      // Set session cookie
      const token = await getIdToken();
      await fetch("/api/auth/session", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ idToken: token }),
      });

      toast.success("Account created! Welcome to ToolDiePrep.");
      router.push("/");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setLoading(false);
    }
  }

  const fields: { id: keyof typeof form; label: string; type: string; placeholder: string }[] = [
    { id: "displayName", label: "Full name",        type: "text",     placeholder: "John Smith" },
    { id: "email",       label: "Email address",    type: "email",    placeholder: "you@example.com" },
    { id: "password",    label: "Password",          type: "password", placeholder: "Min 8 characters" },
    { id: "confirm",     label: "Confirm password", type: "password", placeholder: "••••••••" },
  ];

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <span className="text-2xl font-bold text-primary">ToolDiePrep</span>
          <p className="mt-1 text-sm text-muted-foreground">
            Manufacturing Engineering Interview Platform
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-8 shadow-xl shadow-black/20">
          <h1 className="text-xl font-semibold mb-6">Create your account</h1>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {fields.map(({ id, label, type, placeholder }) => (
              <div key={id}>
                <label className="block text-sm font-medium mb-1" htmlFor={id}>
                  {label}
                </label>
                <input
                  id={id}
                  type={type}
                  value={form[id]}
                  onChange={update(id)}
                  placeholder={placeholder}
                  className={`w-full rounded-lg border bg-input px-3 py-2 text-sm
                    focus:outline-none focus:ring-2 focus:ring-ring
                    ${errors[id] ? "border-destructive" : "border-border"}`}
                />
                {errors[id] && (
                  <p className="mt-1 text-xs text-destructive">{errors[id]}</p>
                )}
              </div>
            ))}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-primary text-primary-foreground py-2 text-sm
                font-medium transition hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed mt-2"
            >
              {loading ? "Creating account…" : "Create account"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link href="/login" className="text-primary hover:underline font-medium">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

