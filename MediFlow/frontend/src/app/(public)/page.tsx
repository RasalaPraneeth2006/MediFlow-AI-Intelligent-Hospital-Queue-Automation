import {
  ArrowRight,
  BadgeCheck,
  Bot,
  CalendarCheck,
  ClipboardCheck,
  FileSignature,
  HandHeart,
  HeartPulse,
  LayoutDashboard,
  ListOrdered,
  MapPinned,
  ShieldCheck,
  Siren,
  Smartphone,
  Stethoscope,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { IstClockBand } from "@/components/home/IstClockBand";
import { TokenBoard } from "@/components/home/TokenBoard";
import { HospitalSearchForm } from "@/components/hospitals/HospitalSearchForm";
import { Badge, DemoBadge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";

// Every number is a fact about this codebase, not a claim about hospitals or outcomes.
const NUMBERS = [
  { value: "6", label: "Separate roles, each with its own login" },
  { value: "#1", label: "Queue rank for every emergency, always" },
  { value: "0", label: "Prescriptions signed by AI" },
  { value: "38", label: "Automated safety and access tests passing" },
];

const STEPS = [
  { icon: MapPinned, title: "Discover", text: "Find a hospital, department or doctor.", href: "/hospitals" },
  { icon: CalendarCheck, title: "Book", text: "Request a visit date (simulated in demo).", href: "/patient/book" },
  { icon: ClipboardCheck, title: "Check-in", text: "Front desk verifies identity and captures consent.", href: "/staff/login" },
  { icon: HeartPulse, title: "Triage", text: "Nurse records vitals; advisory score and red-flag rules.", href: "/staff/login" },
  { icon: Stethoscope, title: "Consult", text: "Doctor reviews, decides and documents.", href: "/staff/login" },
  { icon: FileSignature, title: "Prescription", text: "Signed by the doctor, visible in your portal.", href: "/patient/visits" },
];

const SAFETY = [
  {
    icon: Siren,
    title: "Emergency first, always",
    text: "Deterministic red-flag rules lift emergencies to the front. No score or waiting time can outrank them, and a later calm reading never quietly downgrades one.",
  },
  {
    icon: ShieldCheck,
    title: "Clinicians decide",
    text: "Triage suggestions are advisory. The doctor must accept, modify or reject them before signing, and only the consulting doctor can sign.",
  },
  {
    icon: Bot,
    title: "Explainable, or it abstains",
    text: "Every suggestion shows its reasons, inputs and limits. With missing or implausible vitals it refuses to score and asks for human review.",
  },
];

export default function HomePage() {
  return (
    <>
      {/* 1. First screen: headline + signature token board */}
      <section className="hero-grid border-b border-slate-200/70">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 pb-14 pt-8 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:pb-20 lg:pt-12 [&>*]:min-w-0">
          <div>
            <Badge tone="brand" icon={<HeartPulse className="size-3" aria-hidden />}>
              Hospital OPD platform
            </Badge>
            <h1 className="mt-4 font-display text-[2.6rem] font-extrabold leading-[1.02] tracking-tight text-ink-900 sm:text-6xl lg:text-[4.25rem]">
              Emergencies first.
              <br />
              Everyone in{" "}
              <span className="font-script text-[1.12em] font-normal tracking-normal text-brand-700">flow.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-700">
              <strong className="font-semibold text-ink-900">MediFlow AI</strong> runs a hospital&apos;s outpatient
              department: check-in, nurse triage, a fair queue, doctor consultation and signed prescriptions, in one
              connected system.
            </p>

            <div className="mt-7">
              <HospitalSearchForm />
              <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-500">
                <DemoBadge /> Results are synthetic demo hospitals.
              </p>
            </div>
            {/* Phones get these from the bottom action bar instead. */}
            <div className="mt-7 hidden flex-wrap gap-3 md:flex">
              <ButtonLink href="/patient" size="lg" icon={<Smartphone className="size-4" aria-hidden />}>
                Patient Portal
              </ButtonLink>
              <ButtonLink href="/staff/login" size="lg" variant="secondary" icon={<Stethoscope className="size-4" aria-hidden />}>
                Staff Portal
              </ButtonLink>
            </div>
          </div>

          <TokenBoard />
        </div>
      </section>

      {/* 2. Numbers band */}
      <section aria-label="MediFlow in numbers" className="border-b border-slate-200/70 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          <dl className="grid grid-cols-2 gap-6 lg:grid-cols-4">
            {NUMBERS.map((n) => (
              <div key={n.label} className="flex flex-col border-l-2 border-brand-200 pl-4">
                <dt className="order-2 mt-1 text-sm text-ink-500">{n.label}</dt>
                <dd className="font-display text-4xl font-extrabold text-ink-900 tabular">{n.value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-xs text-ink-500">Source: MediFlow&apos;s role model and automated test suite.</p>
        </div>
      </section>

      {/* 3. Trust before features */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-20">
        <p className="text-sm font-semibold uppercase tracking-wider text-brand-700">Why hospitals can trust it</p>
        <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-ink-900 sm:text-4xl">
          Built around <span className="font-script text-[1.15em] font-normal text-brand-700">clinical safety.</span>
        </h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {SAFETY.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[var(--shadow-card)]">
              <div className="grid size-11 place-items-center rounded-xl bg-brand-50 text-brand-700">
                <Icon className="size-5" aria-hidden />
              </div>
              <h3 className="mt-4 font-semibold text-ink-900">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-500">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Journey: every step is a way in */}
      <section id="how-it-works" className="scroll-mt-20 bg-white py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-wider text-brand-700">How the OPD journey works</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-ink-900 sm:text-4xl">
              Six steps, one <span className="font-script text-[1.15em] font-normal text-brand-700">continuous</span> flow
            </h2>
            <p className="mt-3 text-ink-500">
              Every hand-off is visible to the next person in line, so nobody re-asks the same questions and nobody is
              forgotten in the queue.
            </p>
          </div>
          <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              return (
                <li key={s.title}>
                  <Link
                    href={s.href}
                    className="group flex h-full gap-4 rounded-2xl border border-slate-200/80 bg-canvas p-5 transition-colors hover:border-brand-300 hover:bg-mint"
                  >
                    <div className="relative grid size-12 shrink-0 place-items-center rounded-xl border border-brand-200 bg-white text-brand-700">
                      <Icon className="size-5" aria-hidden />
                      <span className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-brand-700 text-[11px] font-bold text-white">
                        {i + 1}
                      </span>
                    </div>
                    <div className="flex-1">
                      <h3 className="font-semibold text-ink-900">{s.title}</h3>
                      <p className="mt-0.5 text-sm text-ink-500">{s.text}</p>
                      <span className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-brand-700">
                        Try this <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* 5. Audiences */}
      <section className="mx-auto grid max-w-7xl gap-6 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:py-20">
        <article className="flex flex-col rounded-3xl bg-mint p-8">
          <div className="grid size-12 place-items-center rounded-2xl bg-white text-brand-700 shadow-sm">
            <Smartphone className="size-6" aria-hidden />
          </div>
          <h2 className="mt-5 font-display text-2xl font-bold text-ink-900">For patients</h2>
          <ul className="mt-4 space-y-2.5 text-ink-700">
            {[
              "Sign in with your mobile number, no password to remember",
              "Request a visit and see your live token and queue position",
              "Read and print prescriptions signed by your doctor",
              "Check welfare schemes you may be eligible for",
            ].map((t) => (
              <li key={t} className="flex gap-2.5">
                <BadgeCheck className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
                {t}
              </li>
            ))}
          </ul>
          <div className="mt-auto pt-8">
            <ButtonLink href="/patient" icon={<ArrowRight className="size-4" aria-hidden />}>
              Open Patient Portal
            </ButtonLink>
          </div>
        </article>
        <article id="for-staff" className="flex scroll-mt-20 flex-col rounded-3xl bg-brand-950 p-8 text-white">
          <div className="grid size-12 place-items-center rounded-2xl bg-white/10 text-brand-200">
            <UsersRound className="size-6" aria-hidden />
          </div>
          <h2 className="mt-5 font-display text-2xl font-bold">For hospital staff</h2>
          <ul className="mt-4 space-y-2.5 text-brand-50/90">
            {[
              { icon: ClipboardCheck, t: "Front desk: register, capture consent, check in, issue tokens" },
              { icon: HeartPulse, t: "Nurses: structured vitals with a live, explainable advisory preview" },
              { icon: ListOrdered, t: "Transparent queue: emergency first, then severity balanced with waiting time" },
              { icon: LayoutDashboard, t: "Admins: staff, departments, audit trail and hospital metrics" },
            ].map(({ icon: Icon, t }) => (
              <li key={t} className="flex gap-2.5">
                <Icon className="mt-0.5 size-5 shrink-0 text-brand-300" aria-hidden />
                {t}
              </li>
            ))}
          </ul>
          <div className="mt-auto pt-8">
            <ButtonLink href="/staff/login" variant="secondary" icon={<ArrowRight className="size-4" aria-hidden />}>
              Open Staff Portal
            </ButtonLink>
          </div>
        </article>
      </section>

      {/* 6. Emotional band */}
      <IstClockBand />

      {/* 7. Welfare */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="flex flex-col items-start gap-6 rounded-3xl border border-sky-200 bg-sky-tint p-8 md:flex-row md:items-center md:justify-between">
          <div className="flex gap-4">
            <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white text-sky-700 shadow-sm">
              <HandHeart className="size-6" aria-hidden />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold text-ink-900">Government health schemes, explained</h2>
              <p className="mt-1 max-w-2xl text-ink-700">
                See benefits, documents and eligibility for schemes such as PM-JAY, then run a quick pre-check. Guidance
                is preliminary, not an official approval or entitlement.
              </p>
            </div>
          </div>
          <Link
            href="/welfare"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-sky-800 shadow-sm ring-1 ring-sky-200 hover:bg-sky-50"
          >
            Explore schemes <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </section>

      {/* 8. Closing call to action */}
      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6">
        <div className="rounded-3xl bg-brand-950 px-6 py-10 text-white sm:px-10">
          <h2 className="font-display text-3xl font-bold sm:text-4xl">
            See it working in <span className="font-script text-[1.15em] font-normal text-brand-200">sixty seconds.</span>
          </h2>
          <p className="mt-2 max-w-2xl text-brand-50/80">
            Pick a role and walk one patient through the whole visit. Staff password for every demo account:{" "}
            <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-sm">Demo@1234</code>
          </p>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              { role: "Be the patient", hint: "Mobile 9876500001", href: "/patient/login" },
              { role: "Be the nurse", hint: "sunrise.nurse", href: "/staff/login" },
              { role: "Be the doctor", hint: "dr.mehta", href: "/staff/login" },
            ].map((r) => (
              <Link
                key={r.role}
                href={r.href}
                className="group flex items-center justify-between rounded-2xl bg-white/5 px-5 py-4 ring-1 ring-white/10 transition-colors hover:bg-white/10"
              >
                <span>
                  <span className="block font-semibold">{r.role}</span>
                  <span className="font-mono text-sm text-brand-200">{r.hint}</span>
                </span>
                <ArrowRight className="size-5 text-brand-200 transition-transform group-hover:translate-x-1" aria-hidden />
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
