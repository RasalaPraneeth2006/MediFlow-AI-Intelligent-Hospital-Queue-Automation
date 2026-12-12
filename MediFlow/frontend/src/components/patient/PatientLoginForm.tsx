"use client";

import { ArrowLeft, KeyRound, MessageSquareOff, Smartphone, UserRound } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { OtpInput } from "@/components/ui/OtpInput";
import { ApiError, api, errorMessage, type OtpRequestResponse } from "@/lib/api";
import { PHONE_RE } from "@/lib/format";
import { saveSession, useSession } from "@/lib/session";

type Step = "phone" | "otp" | "name";

function safeNext(next: string | null): string {
  return next && next.startsWith("/patient") && !next.startsWith("//") ? next : "/patient";
}

export function PatientLoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const { ready, session } = useSession();

  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [name, setName] = useState("");
  const [challenge, setChallenge] = useState<OtpRequestResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);

  useEffect(() => {
    if (ready && session?.kind === "patient") router.replace(next);
  }, [ready, session, next, router]);

  const requestOtp = async (e?: FormEvent) => {
    e?.preventDefault();
    setError(null);
    if (!PHONE_RE.test(phone)) {
      setFieldError("Enter a 10-digit Indian mobile number starting with 6, 7, 8 or 9.");
      return;
    }
    setFieldError(null);
    setBusy(true);
    try {
      const res = await api.auth.requestOtp(phone);
      setChallenge(res);
      setOtp("");
      setStep("otp");
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === "rate_limited"
          ? "Too many code requests for this number. Please wait a few minutes and try again."
          : errorMessage(err),
      );
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e?: FormEvent) => {
    e?.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(otp)) {
      setFieldError("Enter the 6-digit code.");
      return;
    }
    if (step === "name" && name.trim().length < 2) {
      setFieldError("Please enter your full name.");
      return;
    }
    setFieldError(null);
    setBusy(true);
    try {
      const res = await api.auth.verifyOtp({
        phone,
        otp,
        ...(step === "name" ? { full_name: name.trim() } : {}),
      });
      saveSession({
        kind: "patient",
        token: res.access_token,
        role: "patient",
        name: res.patient.full_name,
        hospitalId: null,
        expiresAt: Date.now() + res.expires_in * 1000,
        patient: res.patient,
      });
      router.replace(next);
    } catch (err) {
      if (err instanceof ApiError && err.is("name_required")) {
        setStep("name");
      } else {
        setError(errorMessage(err));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[var(--shadow-lift)] sm:p-8">
      <div className="mb-6 flex items-center gap-3">
        <div className="grid size-11 place-items-center rounded-2xl bg-mint text-brand-700">
          {step === "phone" ? <Smartphone className="size-5" aria-hidden /> : step === "otp" ? <KeyRound className="size-5" aria-hidden /> : <UserRound className="size-5" aria-hidden />}
        </div>
        <div>
          <h1 className="font-display text-2xl font-bold text-ink-900">
            {step === "phone" ? "Patient sign in" : step === "otp" ? "Enter your code" : "Welcome — what's your name?"}
          </h1>
          <p className="text-sm text-ink-500">
            {step === "phone"
              ? "Use your mobile number. New here? We'll create your profile."
              : step === "otp"
                ? `Code for +91 ${phone}`
                : "This number is new to MediFlow. Add your name to create your demo profile."}
          </p>
        </div>
      </div>

      {error && (
        <Alert tone="danger" className="mb-4">
          {error}
        </Alert>
      )}

      {step === "phone" && (
        <form onSubmit={requestOtp} noValidate className="space-y-4">
          <Field label="Mobile number" required error={fieldError} hint="Demo: any valid number works, e.g. 9876500001">
            {(p) => (
              <div className="flex">
                <span className="inline-flex items-center rounded-l-xl border border-r-0 border-slate-300 bg-slate-50 px-3 text-sm text-ink-500">
                  +91
                </span>
                <Input
                  {...p}
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  className="h-12 rounded-l-none text-base"
                  placeholder="98765 43210"
                />
              </div>
            )}
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={busy}>
            Send code
          </Button>
        </form>
      )}

      {(step === "otp" || step === "name") && (
        <form onSubmit={verify} noValidate className="space-y-5">
          {challenge?.demo_otp && (
            <div className="rounded-2xl border-2 border-dashed border-violet-300 bg-violet-50 p-4">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-violet-800">
                <MessageSquareOff className="size-4" aria-hidden /> Demo code — no SMS sent
              </p>
              <p className="mt-1 font-mono text-3xl font-bold tracking-[0.3em] text-violet-950" aria-label={`Demo code ${challenge.demo_otp.split("").join(" ")}`}>
                {challenge.demo_otp}
              </p>
              <p className="mt-1 text-xs text-violet-900">
                This is a demo environment, so no SMS is sent. The one-time code is shown here instead.
              </p>
            </div>
          )}
          {challenge && !challenge.demo_otp && (
            <Alert tone="info">A code was requested. In demo mode no SMS is delivered; ask the demo operator for the code.</Alert>
          )}
          <div>
            <p id="otp-label" className="mb-1.5 text-sm font-medium text-ink-700">
              6-digit code
            </p>
            <OtpInput value={otp} onChange={setOtp} disabled={busy} invalid={!!fieldError && step === "otp"} describedBy="otp-label" />
            <p className="mt-1.5 text-xs text-ink-500">Code expires in {Math.round((challenge?.expires_in ?? 300) / 60)} minutes.</p>
          </div>
          {step === "name" && (
            <Field label="Full name" required error={fieldError}>
              {(p) => (
                <Input {...p} autoFocus autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="h-12 text-base" />
              )}
            </Field>
          )}
          {fieldError && step === "otp" && <p className="text-xs font-medium text-red-700">{fieldError}</p>}
          <Button type="submit" size="lg" className="w-full" loading={busy}>
            {step === "name" ? "Create profile & sign in" : "Verify & sign in"}
          </Button>
          <div className="flex items-center justify-between text-sm">
            <button
              type="button"
              className="inline-flex items-center gap-1 font-medium text-ink-500 hover:text-ink-900"
              onClick={() => {
                setStep("phone");
                setError(null);
                setFieldError(null);
              }}
            >
              <ArrowLeft className="size-4" aria-hidden /> Change number
            </button>
            <button type="button" className="font-semibold text-brand-700 hover:text-brand-900" onClick={() => requestOtp()} disabled={busy}>
              Resend code
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export function PatientLoginAside() {
  return (
    <div className="space-y-4 pt-6">
      <h2 className="font-display text-3xl font-bold tracking-tight text-ink-900">Your OPD visit, on your phone.</h2>
      <ul className="space-y-3 text-ink-700">
        <li>• See your live token and position in the queue</li>
        <li>• Request a visit at a demo hospital (simulated)</li>
        <li>• Read and print prescriptions signed by your doctor</li>
      </ul>
      <p className="max-w-md text-sm text-ink-500">
        Demo environment: your profile and visits are synthetic and are not shared with any real hospital.
      </p>
    </div>
  );
}
