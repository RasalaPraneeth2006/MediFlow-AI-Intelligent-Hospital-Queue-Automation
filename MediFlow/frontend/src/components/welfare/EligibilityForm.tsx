"use client";

import { ClipboardCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import type { EligibilityCheckInput } from "@/lib/api";
import { cn } from "@/lib/format";

type Tri = "yes" | "no" | "unknown";

function TriState({ legend, value, onChange, hint }: { legend: string; value: Tri; onChange: (v: Tri) => void; hint?: string }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium text-ink-700">{legend}</legend>
      {hint && <p className="text-xs text-ink-500">{hint}</p>}
      <div className="mt-1.5 inline-flex rounded-xl border border-slate-300 bg-white p-0.5">
        {(["yes", "no", "unknown"] as const).map((opt) => (
          <label
            key={opt}
            className={cn(
              "cursor-pointer rounded-lg px-3 py-1.5 text-sm font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-600",
              value === opt ? "bg-brand-700 text-white" : "text-ink-700 hover:bg-slate-100",
            )}
          >
            <input
              type="radio"
              className="sr-only"
              name={legend}
              value={opt}
              checked={value === opt}
              onChange={() => onChange(opt)}
            />
            {opt === "yes" ? "Yes" : opt === "no" ? "No" : "Not sure"}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const triToBool = (t: Tri): boolean | null => (t === "yes" ? true : t === "no" ? false : null);

export function EligibilityForm({ onSubmit, busy }: { onSubmit: (input: EligibilityCheckInput) => void; busy: boolean }) {
  const [age, setAge] = useState("");
  const [income, setIncome] = useState("");
  const [state, setState] = useState("");
  const [years, setYears] = useState("");
  const [bpl, setBpl] = useState<Tri>("unknown");
  const [secc, setSecc] = useState<Tri>("unknown");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    const ageN = Number(age);
    if (!age || !Number.isInteger(ageN) || ageN < 0 || ageN > 120) next.age = "Enter an age between 0 and 120.";
    if (income && (Number.isNaN(Number(income)) || Number(income) < 0)) next.income = "Enter a positive amount or leave blank.";
    if (years && (Number.isNaN(Number(years)) || Number(years) < 0)) next.years = "Enter years or leave blank.";
    setErrors(next);
    if (Object.keys(next).length) return;
    onSubmit({
      age: ageN,
      annual_income: income ? Number(income) : null,
      state: state.trim() || null,
      residence_years: years ? Number(years) : null,
      has_bpl_or_ration_card: triToBool(bpl),
      in_secc_list: triToBool(secc),
    });
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Age" required error={errors.age}>
          {(p) => <Input {...p} inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value)} placeholder="e.g. 45" />}
        </Field>
        <Field label="Annual household income (₹)" hint="Leave blank if unsure" error={errors.income}>
          {(p) => (
            <Input {...p} inputMode="numeric" value={income} onChange={(e) => setIncome(e.target.value)} placeholder="e.g. 180000" />
          )}
        </Field>
        <Field label="State of residence" hint="e.g. Delhi, Telangana">
          {(p) => <Input {...p} value={state} onChange={(e) => setState(e.target.value)} placeholder="State" />}
        </Field>
        <Field label="Years living in this state" error={errors.years}>
          {(p) => <Input {...p} inputMode="numeric" value={years} onChange={(e) => setYears(e.target.value)} placeholder="e.g. 5" />}
        </Field>
      </div>
      <TriState legend="Do you have a BPL or ration card?" value={bpl} onChange={setBpl} />
      <TriState
        legend="Is your family in the SECC 2011 list?"
        hint="Socio-Economic Caste Census — used by PM-JAY."
        value={secc}
        onChange={setSecc}
      />
      <p className="text-xs text-ink-500">
        Only these answers are sent, and only for this check. Nothing is stored against your name.
      </p>
      <Button type="submit" loading={busy} icon={<ClipboardCheck className="size-4" aria-hidden />}>
        Run pre-check
      </Button>
    </form>
  );
}
