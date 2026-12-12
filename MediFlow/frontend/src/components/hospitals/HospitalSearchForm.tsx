"use client";

import { Building2, MapPin, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Field";
import { api } from "@/lib/api";
import { cn } from "@/lib/format";
import { useApiData } from "@/lib/hooks";

export const COMMON_DEPARTMENTS = [
  "General Medicine",
  "Cardiology",
  "Paediatrics",
  "Orthopaedics",
  "Gynaecology",
  "Dermatology",
  "ENT",
  "Ophthalmology",
];

export type HospitalSearch = { q: string; city: string; department: string };

export function searchToQuery(s: HospitalSearch): string {
  const sp = new URLSearchParams();
  if (s.q.trim()) sp.set("q", s.q.trim());
  if (s.city) sp.set("city", s.city);
  if (s.department.trim()) sp.set("department", s.department.trim());
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

/** City + department + free-text hospital search. Navigates to /hospitals?… unless onSearch is given. */
export function HospitalSearchForm({
  initial = { q: "", city: "", department: "" },
  onSearch,
  variant = "hero",
}: {
  initial?: HospitalSearch;
  onSearch?: (s: HospitalSearch) => void;
  variant?: "hero" | "inline";
}) {
  const router = useRouter();
  const [values, setValues] = useState<HospitalSearch>(initial);
  const cities = useApiData(() => api.public.cities(), []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (onSearch) onSearch(values);
    else router.push(`/hospitals${searchToQuery(values)}`);
  };

  const hero = variant === "hero";
  return (
    <form
      role="search"
      aria-label="Search demo hospitals"
      onSubmit={submit}
      className={cn(
        "grid gap-2",
        hero
          ? "rounded-2xl border border-slate-200 bg-white p-2 shadow-[var(--shadow-lift)] sm:grid-cols-[1fr_1fr_1.2fr_auto]"
          : "sm:grid-cols-[1fr_1fr_1.2fr_auto]",
      )}
    >
      <label className="relative block">
        <span className="sr-only">City</span>
        <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-500" aria-hidden />
        {cities.data && cities.data.length > 0 ? (
          <Select
            value={values.city}
            onChange={(e) => setValues({ ...values, city: e.target.value })}
            className={cn("pl-9!", hero && "h-12 border-transparent bg-slate-50")}
          >
            <option value="">Any city</option>
            {cities.data.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        ) : (
          <Input
            value={values.city}
            onChange={(e) => setValues({ ...values, city: e.target.value })}
            placeholder="City"
            className={cn("pl-9!", hero && "h-12 border-transparent bg-slate-50")}
          />
        )}
      </label>
      <label className="relative block">
        <span className="sr-only">Department</span>
        <Building2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-500" aria-hidden />
        <Input
          list="mf-departments"
          value={values.department}
          onChange={(e) => setValues({ ...values, department: e.target.value })}
          placeholder="Department"
          className={cn("pl-9!", hero && "h-12 border-transparent bg-slate-50")}
        />
        <datalist id="mf-departments">
          {COMMON_DEPARTMENTS.map((d) => (
            <option key={d} value={d} />
          ))}
        </datalist>
      </label>
      <label className="relative block">
        <span className="sr-only">Hospital name or keyword</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-500" aria-hidden />
        <Input
          value={values.q}
          onChange={(e) => setValues({ ...values, q: e.target.value })}
          placeholder="Hospital or keyword"
          className={cn("pl-9!", hero && "h-12 border-transparent bg-slate-50")}
        />
      </label>
      <Button type="submit" size={hero ? "lg" : "md"} icon={<Search className="size-4" aria-hidden />}>
        Search
      </Button>
    </form>
  );
}
