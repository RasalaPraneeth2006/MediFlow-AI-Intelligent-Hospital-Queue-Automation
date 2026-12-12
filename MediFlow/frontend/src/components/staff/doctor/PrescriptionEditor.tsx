"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import type { PrescriptionItem } from "@/lib/api";

export const EMPTY_ITEM: PrescriptionItem = { drug: "", dose: "", frequency: "", duration: "", instructions: null };

const COLS: { key: keyof PrescriptionItem; label: string; placeholder: string }[] = [
  { key: "drug", label: "Medicine", placeholder: "e.g. Paracetamol" },
  { key: "dose", label: "Dose", placeholder: "500 mg" },
  { key: "frequency", label: "Frequency", placeholder: "1-0-1" },
  { key: "duration", label: "Duration", placeholder: "5 days" },
  { key: "instructions", label: "Instructions", placeholder: "After food" },
];

export function itemIncomplete(it: PrescriptionItem): boolean {
  return !it.drug.trim() || !it.dose.trim() || !it.frequency.trim() || !it.duration.trim();
}

export function PrescriptionEditor({
  items,
  onChange,
  disabled,
}: {
  items: PrescriptionItem[];
  onChange: (items: PrescriptionItem[]) => void;
  disabled?: boolean;
}) {
  const update = (i: number, key: keyof PrescriptionItem, value: string) =>
    onChange(items.map((it, idx) => (idx === i ? { ...it, [key]: key === "instructions" ? value || null : value } : it)));

  return (
    <div className="space-y-3">
      {items.length === 0 && <p className="text-sm text-ink-500">No medicines added.</p>}
      {items.map((it, i) => (
        <fieldset key={i} className="rounded-xl border border-slate-200 p-3">
          <legend className="px-1 text-xs font-semibold text-ink-500">Medicine {i + 1}</legend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.4fr_0.8fr_0.8fr_0.8fr_1.2fr_auto] lg:items-end">
            {COLS.map((c) => (
              <label key={c.key} className="block">
                <span className="mb-1 block text-xs font-medium text-ink-500">
                  {c.label}
                  {c.key !== "instructions" && <span className="text-red-700"> *</span>}
                </span>
                <Input
                  value={it[c.key] ?? ""}
                  placeholder={c.placeholder}
                  disabled={disabled}
                  onChange={(e) => update(i, c.key, e.target.value)}
                  aria-invalid={c.key !== "instructions" && !String(it[c.key] ?? "").trim() ? true : undefined}
                />
              </label>
            ))}
            <Button
              variant="ghost"
              size="md"
              disabled={disabled}
              onClick={() => onChange(items.filter((_, idx) => idx !== i))}
              aria-label={`Remove medicine ${i + 1}`}
              icon={<Trash2 className="size-4" aria-hidden />}
            />
          </div>
        </fieldset>
      ))}
      <Button variant="secondary" size="sm" disabled={disabled} icon={<Plus className="size-4" aria-hidden />} onClick={() => onChange([...items, { ...EMPTY_ITEM }])}>
        Add medicine
      </Button>
    </div>
  );
}
