"use client";

import { Field, Input, Select } from "@/components/ui/Field";
import type { Consciousness, Vitals } from "@/lib/api";
import { CONSCIOUSNESS_LABEL } from "@/lib/format";

export type VitalsDraft = {
  resp_rate: string;
  spo2: string;
  on_oxygen: "" | "yes" | "no";
  systolic_bp: string;
  heart_rate: string;
  temperature: string;
  consciousness: "" | Consciousness;
};

export const EMPTY_VITALS: VitalsDraft = {
  resp_rate: "",
  spo2: "",
  on_oxygen: "",
  systolic_bp: "",
  heart_rate: "",
  temperature: "",
  consciousness: "",
};

type NumKey = "resp_rate" | "spo2" | "systolic_bp" | "heart_rate" | "temperature";

const NUMERIC: { key: NumKey; label: string; unit: string; min: number; max: number; step?: string }[] = [
  { key: "resp_rate", label: "Respiratory rate", unit: "/min", min: 1, max: 80 },
  { key: "spo2", label: "SpO₂", unit: "%", min: 50, max: 100 },
  { key: "systolic_bp", label: "Systolic BP", unit: "mmHg", min: 40, max: 300 },
  { key: "heart_rate", label: "Heart rate", unit: "bpm", min: 20, max: 250 },
  { key: "temperature", label: "Temperature", unit: "°C", min: 30, max: 45, step: "0.1" },
];

export function draftFromVitals(v: Vitals | null): VitalsDraft {
  if (!v) return EMPTY_VITALS;
  const s = (n: number | null) => (n === null ? "" : String(n));
  return {
    resp_rate: s(v.resp_rate),
    spo2: s(v.spo2),
    on_oxygen: v.on_oxygen === null ? "" : v.on_oxygen ? "yes" : "no",
    systolic_bp: s(v.systolic_bp),
    heart_rate: s(v.heart_rate),
    temperature: s(v.temperature),
    consciousness: v.consciousness ?? "",
  };
}

export function vitalsErrors(d: VitalsDraft): Partial<Record<NumKey, string>> {
  const out: Partial<Record<NumKey, string>> = {};
  for (const f of NUMERIC) {
    const raw = d[f.key].trim();
    if (!raw) continue;
    const n = Number(raw);
    if (Number.isNaN(n) || n < f.min || n > f.max) out[f.key] = `Expected ${f.min}–${f.max} ${f.unit}`;
  }
  return out;
}

/** Converts the draft to API vitals; out-of-range values are sent as null (treated as missing). */
export function toVitals(d: VitalsDraft): Vitals {
  const errs = vitalsErrors(d);
  const num = (k: NumKey) => {
    const raw = d[k].trim();
    if (!raw || errs[k]) return null;
    return Number(raw);
  };
  return {
    resp_rate: num("resp_rate"),
    spo2: num("spo2"),
    on_oxygen: d.on_oxygen === "" ? null : d.on_oxygen === "yes",
    systolic_bp: num("systolic_bp"),
    heart_rate: num("heart_rate"),
    temperature: num("temperature"),
    consciousness: d.consciousness === "" ? null : d.consciousness,
  };
}

export function VitalsForm({ value, onChange }: { value: VitalsDraft; onChange: (v: VitalsDraft) => void }) {
  const errs = vitalsErrors(value);
  return (
    <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
      {NUMERIC.map((f) => (
        <Field key={f.key} label={`${f.label} (${f.unit})`} error={errs[f.key]}>
          {(p) => (
            <Input
              {...p}
              type="number"
              inputMode="decimal"
              min={f.min}
              max={f.max}
              step={f.step ?? "1"}
              value={value[f.key]}
              onChange={(e) => onChange({ ...value, [f.key]: e.target.value })}
            />
          )}
        </Field>
      ))}
      <Field label="On supplemental oxygen">
        {(p) => (
          <Select {...p} value={value.on_oxygen} onChange={(e) => onChange({ ...value, on_oxygen: e.target.value as VitalsDraft["on_oxygen"] })}>
            <option value="">Not recorded</option>
            <option value="no">No — room air</option>
            <option value="yes">Yes</option>
          </Select>
        )}
      </Field>
      <Field label="Consciousness (ACVPU)">
        {(p) => (
          <Select
            {...p}
            value={value.consciousness}
            onChange={(e) => onChange({ ...value, consciousness: e.target.value as VitalsDraft["consciousness"] })}
          >
            <option value="">Not recorded</option>
            {(["A", "C", "V", "P", "U"] as const).map((c) => (
              <option key={c} value={c}>
                {CONSCIOUSNESS_LABEL[c]}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </div>
  );
}
