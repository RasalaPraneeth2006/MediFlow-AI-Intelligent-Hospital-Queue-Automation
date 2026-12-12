import Link from "next/link";
import { Logo } from "./Logo";

export function Footer() {
  return (
    <footer className="no-print mt-auto border-t border-slate-200 bg-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-3 max-w-sm text-sm text-ink-500">
            Outpatient operations, in flow — discovery, check-in, triage, consultation and prescriptions for hospital OPDs.
          </p>
        </div>
        <div>
          <h2 className="text-sm font-semibold text-ink-900">Patients</h2>
          <ul className="mt-3 space-y-2 text-sm text-ink-500">
            <li><Link className="hover:text-brand-700" href="/hospitals">Find a hospital</Link></li>
            <li><Link className="hover:text-brand-700" href="/welfare">Welfare schemes</Link></li>
            <li><Link className="hover:text-brand-700" href="/patient">Patient Portal</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="text-sm font-semibold text-ink-900">Hospitals</h2>
          <ul className="mt-3 space-y-2 text-sm text-ink-500">
            <li><Link className="hover:text-brand-700" href="/staff/login">Staff Portal</Link></li>
            <li><Link className="hover:text-brand-700" href="/#for-staff">For hospital teams</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-slate-100">
        <div className="mx-auto max-w-7xl space-y-2 px-4 py-6 text-xs leading-relaxed text-ink-500 sm:px-6">
          <p>
            <strong className="text-ink-700">Demo software.</strong> MediFlow AI is a student project running on synthetic
            data. It is not a medical device and holds no regulatory, security or compliance certification. Hospitals,
            doctors, appointments and metrics shown are fictional; no real bookings, payments, SMS or WhatsApp messages
            are made.
          </p>
          <p>
            Triage and priority suggestions are <strong className="text-ink-700">advisory only</strong> — a qualified
            clinician makes every diagnosis and prescribing decision. Welfare scheme checks are preliminary guidance, not an
            official approval or entitlement. In an emergency, call 112 or go to the nearest emergency department.
          </p>
          <p>
            © MediFlow AI — demo project · <span className="font-semibold text-ink-700">Designed &amp; built by Manoj</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
