"use client";

import { UserPlus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { Field, Input } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { LoadingBlock } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { api, errorMessage, type PlatformHospital, type StaffUser } from "@/lib/api";
import { useApiData } from "@/lib/hooks";

export function HospitalAdminsDrawer({ hospital, onClose }: { hospital: PlatformHospital | null; onClose: () => void }) {
  return (
    <Modal
      open={hospital !== null}
      onClose={onClose}
      variant="drawer"
      title="Hospital administrators"
      description={hospital?.name}
    >
      {hospital && <AdminsPanel key={hospital.id} hospitalId={hospital.id} />}
    </Modal>
  );
}

function AdminsPanel({ hospitalId }: { hospitalId: number }) {
  const toast = useToast();
  const admins = useApiData(() => api.platform.admins(hospitalId), [hospitalId]);
  const [busyId, setBusyId] = useState<number | null>(null);

  const toggle = async (u: StaffUser) => {
    setBusyId(u.id);
    try {
      const updated = await api.platform.updateAdmin(u.id, { is_active: !u.is_active });
      admins.mutate((prev) => prev?.map((x) => (x.id === updated.id ? updated : x)));
      toast.success(updated.is_active ? "Admin activated" : "Admin deactivated", updated.full_name);
    } catch (err) {
      toast.error("Update failed", errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <section>
        <h3 className="mb-2 text-sm font-semibold text-ink-900">Current admins</h3>
        {admins.loading ? (
          <LoadingBlock />
        ) : admins.error ? (
          <ErrorState error={admins.error} onRetry={admins.reload} />
        ) : !admins.data || admins.data.length === 0 ? (
          <EmptyState title="No hospital admins yet" description="Create one below so the hospital can manage its staff." />
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {admins.data.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="font-medium text-ink-900">{u.full_name}</p>
                  <p className="font-mono text-xs text-ink-500">{u.username}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={u.is_active ? "green" : "neutral"}>{u.is_active ? "Active" : "Inactive"}</Badge>
                  <Button size="sm" variant="secondary" loading={busyId === u.id} onClick={() => toggle(u)}>
                    {u.is_active ? "Deactivate" : "Activate"}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <CreateAdminForm hospitalId={hospitalId} onCreated={(u) => admins.mutate((prev) => [...(prev ?? []), u])} />
    </div>
  );
}

function CreateAdminForm({ hospitalId, onCreated }: { hospitalId: number; onCreated: (u: StaffUser) => void }) {
  const toast = useToast();
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (fullName.trim().length < 2) next.fullName = "Enter the full name.";
    if (!/^[a-z0-9._-]{3,40}$/i.test(username)) next.username = "3–40 characters: letters, numbers, dot, dash or underscore.";
    if (password.length < 8) next.password = "Password must be at least 8 characters.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    setServerError(null);
    try {
      const u = await api.platform.createAdmin(hospitalId, { full_name: fullName.trim(), username: username.trim(), password });
      onCreated(u);
      setFullName("");
      setUsername("");
      setPassword("");
      toast.success("Hospital admin created", u.username);
    } catch (err) {
      setServerError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-3 rounded-xl border border-slate-200 p-4">
      <h3 className="text-sm font-semibold text-ink-900">Create hospital admin</h3>
      <Field label="Full name" required error={errors.fullName}>
        {(p) => <Input {...p} value={fullName} onChange={(e) => setFullName(e.target.value)} />}
      </Field>
      <Field label="Username" required error={errors.username}>
        {(p) => <Input {...p} autoCapitalize="none" autoComplete="off" value={username} onChange={(e) => setUsername(e.target.value)} />}
      </Field>
      <Field label="Initial password" required error={errors.password} hint="Minimum 8 characters. Share it securely.">
        {(p) => <Input {...p} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
      </Field>
      {serverError && <Alert tone="danger">{serverError}</Alert>}
      <Button type="submit" loading={busy} icon={<UserPlus className="size-4" aria-hidden />}>
        Create admin
      </Button>
    </form>
  );
}
