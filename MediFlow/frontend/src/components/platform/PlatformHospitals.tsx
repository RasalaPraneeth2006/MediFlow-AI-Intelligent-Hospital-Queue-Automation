"use client";

import { Building2, CheckCircle2, PauseCircle, Plus, RotateCcw, Users } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Badge, DemoBadge, type Tone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingBlock } from "@/components/ui/Spinner";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/Table";
import { useToast } from "@/components/ui/Toast";
import { api, errorMessage, type HospitalStatus, type Plan, type PlatformHospital } from "@/lib/api";
import { useApiData } from "@/lib/hooks";
import { HospitalAdminsDrawer } from "./HospitalAdminsDrawer";

const STATUS_TONE: Record<HospitalStatus, Tone> = { pending: "amber", verified: "green", suspended: "red" };
const STATUS_LABEL: Record<HospitalStatus, string> = { pending: "Pending", verified: "Verified", suspended: "Suspended" };

type StatusChange = { hospital: PlatformHospital; to: HospitalStatus };

export function PlatformHospitals() {
  const toast = useToast();
  const [filter, setFilter] = useState<HospitalStatus | "">("");
  const hospitals = useApiData(() => api.platform.hospitals(filter || undefined), [filter]);
  const plans = useApiData(() => api.platform.plans(), []);
  const [onboardOpen, setOnboardOpen] = useState(false);
  const [statusChange, setStatusChange] = useState<StatusChange | null>(null);
  const [adminsFor, setAdminsFor] = useState<PlatformHospital | null>(null);
  const [planBusy, setPlanBusy] = useState<number | null>(null);

  const merge = (h: { id: number } & Partial<PlatformHospital>) =>
    hospitals.mutate((prev) => prev?.map((x) => (x.id === h.id ? { ...x, ...h } : x)));

  const changePlan = async (h: PlatformHospital, code: string) => {
    setPlanBusy(h.id);
    try {
      merge(await api.platform.setHospitalPlan(h.id, code));
      toast.success("Plan changed", `${h.name} → ${code} (simulated)`);
    } catch (err) {
      toast.error("Plan change failed", errorMessage(err));
    } finally {
      setPlanBusy(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Hospitals"
        description="Onboard, verify and suspend hospitals; assign plans and hospital administrators. Every action is audited."
        actions={
          <Button icon={<Plus className="size-4" aria-hidden />} onClick={() => setOnboardOpen(true)}>
            Onboard hospital
          </Button>
        }
      />
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3">
          <label htmlFor="hstatus" className="text-sm font-medium text-ink-700">
            Status
          </label>
          <Select id="hstatus" value={filter} onChange={(e) => setFilter(e.target.value as HospitalStatus | "")} className="w-auto min-w-40">
            <option value="">All</option>
            {(Object.keys(STATUS_LABEL) as HospitalStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </Select>
        </div>
        {hospitals.loading ? (
          <LoadingBlock />
        ) : hospitals.error ? (
          <ErrorState error={hospitals.error} onRetry={hospitals.reload} />
        ) : !hospitals.data || hospitals.data.length === 0 ? (
          <EmptyState icon={<Building2 className="size-5" aria-hidden />} title="No hospitals for this filter" />
        ) : (
          <Table className="min-w-[56rem]">
            <THead>
              <tr>
                <TH>Hospital</TH>
                <TH>Status</TH>
                <TH>Plan (simulated)</TH>
                <TH className="text-right">Admins / staff</TH>
                <TH className="text-right">Actions</TH>
              </tr>
            </THead>
            <TBody>
              {hospitals.data.map((h) => (
                <TR key={h.id}>
                  <TD>
                    <p className="flex items-center gap-2 font-semibold text-ink-900">
                      {h.name} <DemoBadge />
                    </p>
                    <p className="text-xs text-ink-500">
                      {h.city}, {h.state} · {h.phone}
                    </p>
                  </TD>
                  <TD>
                    <Badge tone={STATUS_TONE[h.status]}>{STATUS_LABEL[h.status]}</Badge>
                  </TD>
                  <TD>
                    <label className="sr-only" htmlFor={`plan-${h.id}`}>
                      Plan for {h.name}
                    </label>
                    <Select
                      id={`plan-${h.id}`}
                      value={h.plan_code ?? ""}
                      disabled={planBusy === h.id || !plans.data}
                      onChange={(e) => e.target.value && changePlan(h, e.target.value)}
                      className="h-9 w-auto min-w-36"
                    >
                      <option value="" disabled>
                        No plan
                      </option>
                      {(plans.data ?? []).map((p: Plan) => (
                        <option key={p.code} value={p.code} disabled={!p.is_active && p.code !== h.plan_code}>
                          {p.name} ({p.code})
                        </option>
                      ))}
                    </Select>
                  </TD>
                  <TD className="tabular text-right">
                    {h.admin_count} / {h.staff_count}
                  </TD>
                  <TD>
                    <div className="flex justify-end gap-1.5">
                      {h.status !== "verified" && (
                        <Button size="sm" variant="subtle" icon={<CheckCircle2 className="size-4" aria-hidden />} onClick={() => setStatusChange({ hospital: h, to: "verified" })}>
                          {h.status === "suspended" ? "Reinstate" : "Verify"}
                        </Button>
                      )}
                      {h.status !== "suspended" && (
                        <Button size="sm" variant="ghost" icon={<PauseCircle className="size-4" aria-hidden />} onClick={() => setStatusChange({ hospital: h, to: "suspended" })}>
                          Suspend
                        </Button>
                      )}
                      {h.status === "verified" && (
                        <Button size="sm" variant="ghost" icon={<RotateCcw className="size-4" aria-hidden />} onClick={() => setStatusChange({ hospital: h, to: "pending" })}>
                          Back to pending
                        </Button>
                      )}
                      <Button size="sm" variant="secondary" icon={<Users className="size-4" aria-hidden />} onClick={() => setAdminsFor(h)}>
                        Admins
                      </Button>
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>

      <Modal open={onboardOpen} onClose={() => setOnboardOpen(false)} title="Onboard hospital" description="New hospitals start as Pending until verified.">
        {onboardOpen && (
          <OnboardForm
            plans={plans.data ?? []}
            onCancel={() => setOnboardOpen(false)}
            onCreated={(h) => {
              setOnboardOpen(false);
              hospitals.mutate((prev) => [...(prev ?? []), { ...h, admin_count: 0, staff_count: 0 }]);
              toast.success("Hospital onboarded", `${h.name} is pending verification. Add a hospital admin next.`);
            }}
          />
        )}
      </Modal>

      <Modal
        open={statusChange !== null}
        onClose={() => setStatusChange(null)}
        size="sm"
        title={statusChange ? `${statusChange.to === "suspended" ? "Suspend" : statusChange.to === "verified" ? "Verify" : "Move to pending"}: ${statusChange.hospital.name}` : ""}
      >
        {statusChange && (
          <StatusForm
            key={`${statusChange.hospital.id}-${statusChange.to}`}
            change={statusChange}
            onCancel={() => setStatusChange(null)}
            onDone={(h) => {
              setStatusChange(null);
              merge(h);
              toast.success(`Hospital ${STATUS_LABEL[h.status].toLowerCase()}`, h.name);
            }}
          />
        )}
      </Modal>

      <HospitalAdminsDrawer
        hospital={adminsFor}
        onClose={() => {
          setAdminsFor(null);
          hospitals.reload();
        }}
      />
    </>
  );
}

function StatusForm({ change, onCancel, onDone }: { change: StatusChange; onCancel: () => void; onDone: (h: PlatformHospital) => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const reasonRequired = change.to === "suspended";

  const submit = async () => {
    if (reasonRequired && reason.trim().length < 3) {
      setError("A reason is required to suspend a hospital.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const h = await api.platform.setHospitalStatus(change.hospital.id, { status: change.to, reason: reason.trim() || undefined });
      onDone({ ...change.hospital, ...h });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {change.to === "suspended" ? (
        <Alert tone="warning">All staff of this hospital will be blocked from every workspace action until it is reinstated.</Alert>
      ) : change.to === "verified" ? (
        <p className="text-sm text-ink-700">The hospital becomes visible in public discovery (as demo data) and its staff can work normally.</p>
      ) : (
        <p className="text-sm text-ink-700">The hospital is hidden from public discovery until verified again.</p>
      )}
      <Field label={reasonRequired ? "Reason" : "Reason (optional)"} required={reasonRequired} error={error}>
        {(p) => <Textarea {...p} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />}
      </Field>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button variant={change.to === "suspended" ? "danger" : "primary"} onClick={submit} loading={busy}>
          Confirm
        </Button>
      </div>
    </div>
  );
}

function OnboardForm({
  plans,
  onCancel,
  onCreated,
}: {
  plans: Plan[];
  onCancel: () => void;
  onCreated: (h: Awaited<ReturnType<typeof api.platform.createHospital>>) => void;
}) {
  const [v, setV] = useState({ name: "", city: "", state: "", address: "", phone: "", plan_code: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    (["name", "city", "state", "address"] as const).forEach((k) => {
      if (v[k].trim().length < 2) next[k] = "Required.";
    });
    if (!/^[0-9+\-\s]{6,20}$/.test(v.phone)) next.phone = "Enter a phone number.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    setServerError(null);
    try {
      onCreated(
        await api.platform.createHospital({
          name: v.name.trim(),
          city: v.city.trim(),
          state: v.state.trim(),
          address: v.address.trim(),
          phone: v.phone.trim(),
          plan_code: v.plan_code || null,
        }),
      );
    } catch (err) {
      setServerError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field label="Hospital name" required error={errors.name} hint='Demo records should end with "(Demo)".'>
        {(p) => <Input {...p} value={v.name} onChange={set("name")} />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="City" required error={errors.city}>
          {(p) => <Input {...p} value={v.city} onChange={set("city")} />}
        </Field>
        <Field label="State" required error={errors.state}>
          {(p) => <Input {...p} value={v.state} onChange={set("state")} />}
        </Field>
        <Field label="Phone" required error={errors.phone}>
          {(p) => <Input {...p} type="tel" value={v.phone} onChange={set("phone")} />}
        </Field>
        <Field label="Plan (simulated)">
          {(p) => (
            <Select {...p} value={v.plan_code} onChange={set("plan_code")}>
              <option value="">Assign later</option>
              {plans
                .filter((pl) => pl.is_active)
                .map((pl) => (
                  <option key={pl.code} value={pl.code}>
                    {pl.name} ({pl.code})
                  </option>
                ))}
            </Select>
          )}
        </Field>
      </div>
      <Field label="Address" required error={errors.address}>
        {(p) => <Textarea {...p} rows={2} value={v.address} onChange={set("address")} />}
      </Field>
      {serverError && <Alert tone="danger">{serverError}</Alert>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          Onboard hospital
        </Button>
      </div>
    </form>
  );
}
