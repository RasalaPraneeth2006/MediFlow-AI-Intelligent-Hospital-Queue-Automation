import type { Vitals } from "@/lib/api";
import { CONSCIOUSNESS_LABEL } from "@/lib/format";

const ROWS: { key: keyof Vitals; label: string; unit?: string }[] = [
  { key: "resp_rate", label: "Resp. rate", unit: "/min" },
  { key: "spo2", label: "SpO₂", unit: "%" },
  { key: "on_oxygen", label: "On oxygen" },
  { key: "systolic_bp", label: "Systolic BP", unit: "mmHg" },
  { key: "heart_rate", label: "Heart rate", unit: "bpm" },
  { key: "temperature", label: "Temperature", unit: "°C" },
  { key: "consciousness", label: "ACVPU" },
];

export function VitalsSummary({ vitals }: { vitals: Vitals | null }) {
  if (!vitals) return <p className="text-sm text-ink-500">No vitals recorded yet.</p>;
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {ROWS.map((r) => {
        const v = vitals[r.key];
        let text: string;
        if (v === null || v === undefined) text = "—";
        else if (typeof v === "boolean") text = v ? "Yes" : "No";
        else if (r.key === "consciousness") text = CONSCIOUSNESS_LABEL[String(v)] ?? String(v);
        else text = `${v}${r.unit ? ` ${r.unit}` : ""}`;
        return (
          <div key={r.key} className="rounded-xl bg-slate-50 px-3 py-2">
            <dt className="text-xs text-ink-500">{r.label}</dt>
            <dd className="tabular text-sm font-semibold text-ink-900">{text}</dd>
          </div>
        );
      })}
    </dl>
  );
}
