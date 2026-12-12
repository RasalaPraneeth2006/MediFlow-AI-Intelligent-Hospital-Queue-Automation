"use client";

import { CreditCard, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Badge, DemoBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingBlock } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { api, errorMessage, type Plan } from "@/lib/api";
import { formatINR } from "@/lib/format";
import { useApiData } from "@/lib/hooks";

export function PlatformPlans() {
  const toast = useToast();
  const plans = useApiData(() => api.platform.plans(), []);
  const [editing, setEditing] = useState<Plan | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [busyCode, setBusyCode] = useState<string | null>(null);

  const toggle = async (p: Plan) => {
    setBusyCode(p.code);
    try {
      const u = await api.platform.updatePlan(p.code, { is_active: !p.is_active });
      plans.mutate((prev) => prev?.map((x) => (x.code === u.code ? u : x)));
      toast.success(u.is_active ? "Plan activated" : "Plan retired", u.name);
    } catch (err) {
      toast.error("Update failed", errorMessage(err));
    } finally {
      setBusyCode(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Subscription plans"
        description="Simulated — no real billing. Prices are illustrative and never charged."
        actions={
          <Button
            icon={<Plus className="size-4" aria-hidden />}
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            New plan
          </Button>
        }
      />
      {plans.loading ? (
        <LoadingBlock />
      ) : plans.error ? (
        <Card>
          <ErrorState error={plans.error} onRetry={plans.reload} />
        </Card>
      ) : !plans.data || plans.data.length === 0 ? (
        <Card>
          <EmptyState icon={<CreditCard className="size-5" aria-hidden />} title="No plans yet" />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {plans.data.map((p) => (
            <article key={p.code} className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[var(--shadow-card)]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-xs font-semibold text-ink-500">{p.code}</p>
                  <h2 className="font-display text-lg font-bold text-ink-900">{p.name}</h2>
                </div>
                <Badge tone={p.is_active ? "green" : "neutral"}>{p.is_active ? "Active" : "Retired"}</Badge>
              </div>
              <p className="mt-3 font-display text-3xl font-bold text-ink-900">
                {formatINR(p.monthly_price_inr)}
                <span className="text-sm font-medium text-ink-500"> / month</span>
              </p>
              <div className="mt-1">
                <DemoBadge label="Simulated — no real billing" />
              </div>
              <p className="mt-3 text-sm text-ink-700">Up to {p.max_doctors} doctors</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-700">
                {p.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              <div className="mt-auto flex gap-2 pt-5">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setEditing(p);
                    setFormOpen(true);
                  }}
                >
                  Edit
                </Button>
                <Button size="sm" variant="ghost" loading={busyCode === p.code} onClick={() => toggle(p)}>
                  {p.is_active ? "Retire" : "Activate"}
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit ${editing.name}` : "New plan"}
        description="Simulated pricing — no payment is ever collected."
      >
        {formOpen && (
          <PlanForm
            key={editing?.code ?? "new"}
            editing={editing}
            onCancel={() => setFormOpen(false)}
            onSaved={(p, created) => {
              setFormOpen(false);
              plans.mutate((prev) => (created ? [...(prev ?? []), p] : prev?.map((x) => (x.code === p.code ? p : x))));
              toast.success(created ? "Plan created" : "Plan updated", p.name);
            }}
          />
        )}
      </Modal>
    </>
  );
}

function PlanForm({ editing, onCancel, onSaved }: { editing: Plan | null; onCancel: () => void; onSaved: (p: Plan, created: boolean) => void }) {
  const [code, setCode] = useState(editing?.code ?? "");
  const [name, setName] = useState(editing?.name ?? "");
  const [price, setPrice] = useState(editing ? String(editing.monthly_price_inr) : "");
  const [maxDoctors, setMaxDoctors] = useState(editing ? String(editing.max_doctors) : "");
  const [features, setFeatures] = useState((editing?.features ?? []).join("\n"));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!editing && !/^[A-Z0-9_]{2,30}$/.test(code)) next.code = "2–30 uppercase letters, digits or underscore (e.g. STARTER).";
    if (name.trim().length < 2) next.name = "Enter a plan name.";
    if (price === "" || Number.isNaN(Number(price)) || Number(price) < 0) next.price = "Enter a price in ₹.";
    if (!Number.isInteger(Number(maxDoctors)) || Number(maxDoctors) < 1) next.maxDoctors = "Enter a whole number ≥ 1.";
    setErrors(next);
    if (Object.keys(next).length) return;
    const body = {
      name: name.trim(),
      monthly_price_inr: Number(price),
      max_doctors: Number(maxDoctors),
      features: features
        .split("\n")
        .map((f) => f.trim())
        .filter(Boolean),
    };
    setBusy(true);
    setServerError(null);
    try {
      if (editing) onSaved(await api.platform.updatePlan(editing.code, body), false);
      else onSaved(await api.platform.createPlan({ ...body, code }), true);
    } catch (err) {
      setServerError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Code" required={!editing} error={errors.code}>
          {(p) => <Input {...p} value={code} disabled={!!editing} onChange={(e) => setCode(e.target.value.toUpperCase())} className="font-mono" />}
        </Field>
        <Field label="Name" required error={errors.name}>
          {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="Monthly price (₹, simulated)" required error={errors.price}>
          {(p) => <Input {...p} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} />}
        </Field>
        <Field label="Max doctors" required error={errors.maxDoctors}>
          {(p) => <Input {...p} inputMode="numeric" value={maxDoctors} onChange={(e) => setMaxDoctors(e.target.value)} />}
        </Field>
      </div>
      <Field label="Features" hint="One per line">
        {(p) => <Textarea {...p} rows={4} value={features} onChange={(e) => setFeatures(e.target.value)} />}
      </Field>
      {serverError && <Alert tone="danger">{serverError}</Alert>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          {editing ? "Save plan" : "Create plan"}
        </Button>
      </div>
    </form>
  );
}
