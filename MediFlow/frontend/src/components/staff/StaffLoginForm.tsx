"use client";

import { ChevronDown, Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { ApiError, api, errorMessage, type StaffRole } from "@/lib/api";
import { homeFor, ROLE_LABEL, saveSession, STAFF_HOME, useSession } from "@/lib/session";

const DEMO_PASSWORD = "Demo@1234";
const DEMO_ACCOUNTS: { username: string; role: StaffRole; hospital: string; note?: string }[] = [
  { username: "sunrise.reception", role: "receptionist", hospital: "Sunrise" },
  { username: "sunrise.nurse", role: "nurse", hospital: "Sunrise" },
  { username: "dr.mehta", role: "doctor", hospital: "Sunrise", note: "General Medicine" },
  { username: "dr.rao", role: "doctor", hospital: "Sunrise", note: "Cardiology" },
  { username: "sunrise.admin", role: "hospital_admin", hospital: "Sunrise Multispeciality (Demo)" },
  { username: "lakeview.admin", role: "hospital_admin", hospital: "Lakeview Community Hospital (Demo)" },
  { username: "platform.admin", role: "platform_admin", hospital: "—" },
];

function safeNext(next: string | null, role: StaffRole): string {
  if (!next || next.startsWith("//")) return STAFF_HOME[role];
  const home = STAFF_HOME[role];
  // Only honour `next` when it is inside the signed-in role's own area.
  return next.startsWith(home) ? next : home;
}

export function StaffLoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { ready, session } = useSession();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ username?: string; password?: string }>({});
  const [demoOpen, setDemoOpen] = useState(true);

  useEffect(() => {
    if (ready && session?.kind === "staff") router.replace(homeFor(session.role));
  }, [ready, session, router]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const fe: typeof fieldErrors = {};
    if (!username.trim()) fe.username = "Enter your username.";
    if (password.length < 8) fe.password = "Password must be at least 8 characters.";
    setFieldErrors(fe);
    if (fe.username || fe.password) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.auth.staffLogin(username.trim(), password);
      saveSession({
        kind: "staff",
        token: res.access_token,
        role: res.user.role,
        name: res.user.full_name,
        hospitalId: res.user.hospital_id,
        expiresAt: Date.now() + res.expires_in * 1000,
        user: res.user,
      });
      router.replace(safeNext(params.get("next"), res.user.role));
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 401
          ? "Username or password is incorrect, or the account is inactive."
          : errorMessage(err),
      );
    } finally {
      setBusy(false);
    }
  };

  const fill = (u: string) => {
    setUsername(u);
    setPassword(DEMO_PASSWORD);
    setFieldErrors({});
    setError(null);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[var(--shadow-lift)] sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-2xl bg-brand-950 text-brand-200">
            <LockKeyhole className="size-5" aria-hidden />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-ink-900">Staff sign in</h1>
            <p className="text-sm text-ink-500">Individual accounts for hospital and platform staff.</p>
          </div>
        </div>
        {error && (
          <Alert tone="danger" className="mb-4">
            {error}
          </Alert>
        )}
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field label="Username" required error={fieldErrors.username}>
            {(p) => (
              <Input
                {...p}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="h-11"
              />
            )}
          </Field>
          <Field label="Password" required error={fieldErrors.password}>
            {(p) => (
              <div className="relative">
                <Input
                  {...p}
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-ink-500 hover:bg-slate-100"
                  aria-label={show ? "Hide password" : "Show password"}
                  aria-pressed={show}
                >
                  {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                </button>
              </div>
            )}
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={busy}>
            Sign in
          </Button>
        </form>
      </div>

      <section className="rounded-2xl border border-dashed border-violet-300 bg-violet-50/70">
        <button
          type="button"
          onClick={() => setDemoOpen((o) => !o)}
          aria-expanded={demoOpen}
          aria-controls="demo-accounts"
          className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-violet-950"
        >
          Demo accounts (synthetic) — click to fill
          <ChevronDown className={`size-4 transition-transform ${demoOpen ? "rotate-180" : ""}`} aria-hidden />
        </button>
        {demoOpen && (
          <div id="demo-accounts" className="px-2 pb-3">
            <p className="px-2 pb-2 text-xs text-violet-900">
              Password for every demo account: <code className="rounded bg-white px-1 font-mono">{DEMO_PASSWORD}</code>
            </p>
            <ul className="divide-y divide-violet-200/70 overflow-hidden rounded-xl bg-white">
              {DEMO_ACCOUNTS.map((a) => (
                <li key={a.username}>
                  <button
                    type="button"
                    onClick={() => fill(a.username)}
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-violet-50"
                  >
                    <span className="min-w-0">
                      <span className="block font-mono text-sm font-semibold text-ink-900">{a.username}</span>
                      <span className="block truncate text-xs text-ink-500">
                        {a.hospital}
                        {a.note ? ` · ${a.note}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs font-semibold text-violet-800">{ROLE_LABEL[a.role]}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}

export function StaffLoginAside() {
  return (
    <div className="space-y-5 pt-6">
      <h2 className="font-display text-3xl font-bold tracking-tight text-ink-900">One workspace per role.</h2>
      <ul className="space-y-3 text-ink-700">
        <li>• Front desk, nurse, doctor and admins each see only what they need</li>
        <li>• Hospital data is isolated per hospital</li>
        <li>• Every clinical and admin action is recorded in an audit trail</li>
      </ul>
      <p className="flex max-w-md items-start gap-2 rounded-xl bg-white/80 p-3 text-sm text-ink-500 ring-1 ring-slate-200">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-700" aria-hidden />
        Triage suggestions are advisory. Only a doctor can record a diagnosis, prescribe and sign a consultation.
      </p>
    </div>
  );
}
