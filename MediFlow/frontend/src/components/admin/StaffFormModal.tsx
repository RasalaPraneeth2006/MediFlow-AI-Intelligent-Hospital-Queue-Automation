"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Input, Select } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { api, errorMessage, type Department, type StaffCreate, type StaffUpdate, type StaffUser } from "@/lib/api";
import { humanize } from "@/lib/format";

type CreatableRole = StaffCreate["role"];

/** Known per-user capability toggles. Unknown keys already on a user are preserved and shown too. */
const KNOWN_FEATURES: { key: string; label: string; description: string }[] = [
  {
    key: "ai_triage_assist",
    label: "AI triage assist",
    description: "Show the advisory triage panel. Advisory only — clinicians always decide.",
  },
];

export function StaffFormModal({
  open,
  editing,
  departments,
  onClose,
  onSaved,
}: {
  open: boolean;
  editing: StaffUser | null;
  departments: Department[];
  onClose: () => void;
  onSaved: (u: StaffUser, created: boolean) => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={editing ? `Edit ${editing.full_name}` : "Add staff member"}
      description="Each person gets an individual account — never share role logins."
    >
      {open && (
        <StaffForm key={editing?.id ?? "new"} editing={editing} departments={departments} onCancel={onClose} onSaved={onSaved} />
      )}
    </Modal>
  );
}

function StaffForm({
  editing,
  departments,
  onCancel,
  onSaved,
}: {
  editing: StaffUser | null;
  departments: Department[];
  onCancel: () => void;
  onSaved: (u: StaffUser, created: boolean) => void;
}) {
  const [username, setUsername] = useState(editing?.username ?? "");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState(editing?.full_name ?? "");
  const [role, setRole] = useState<CreatableRole | "hospital_admin" | "platform_admin">(editing?.role ?? "doctor");
  const [departmentId, setDepartmentId] = useState(editing?.department_id ? String(editing.department_id) : "");
  const [specialty, setSpecialty] = useState(editing?.specialty ?? "");
  const [qualifications, setQualifications] = useState(editing?.qualifications ?? "");
  const [experience, setExperience] = useState(editing?.experience_years != null ? String(editing.experience_years) : "");
  const [languages, setLanguages] = useState((editing?.languages ?? []).join(", "));
  const [fee, setFee] = useState(editing?.consultation_fee != null ? String(editing.consultation_fee) : "");
  const [features, setFeatures] = useState<Record<string, boolean>>(editing?.features ?? { ai_triage_assist: true });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isDoctor = role === "doctor";
  const featureKeys = Array.from(new Set([...KNOWN_FEATURES.map((f) => f.key), ...Object.keys(features)]));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!editing && !/^[a-z0-9._-]{3,40}$/i.test(username)) next.username = "3–40 characters: letters, numbers, dot, dash or underscore.";
    if (!editing && password.length < 8) next.password = "Password must be at least 8 characters.";
    if (editing && password && password.length < 8) next.password = "New password must be at least 8 characters.";
    if (fullName.trim().length < 2) next.fullName = "Enter the full name.";
    if (isDoctor && !departmentId) next.department = "Doctors must belong to a department.";
    if (experience && (Number.isNaN(Number(experience)) || Number(experience) < 0)) next.experience = "Enter years as a number.";
    if (fee && (Number.isNaN(Number(fee)) || Number(fee) < 0)) next.fee = "Enter a fee in ₹.";
    setErrors(next);
    if (Object.keys(next).length) return;

    const common = {
      full_name: fullName.trim(),
      department_id: departmentId ? Number(departmentId) : null,
      specialty: isDoctor ? specialty.trim() || null : null,
      qualifications: isDoctor ? qualifications.trim() || null : null,
      experience_years: isDoctor && experience ? Number(experience) : null,
      languages: isDoctor
        ? languages
            .split(",")
            .map((l) => l.trim())
            .filter(Boolean)
        : [],
      consultation_fee: isDoctor && fee ? Number(fee) : null,
      features,
    };

    setBusy(true);
    setServerError(null);
    try {
      if (editing) {
        const body: StaffUpdate = { ...common, ...(password ? { password } : {}) };
        onSaved(await api.hospitalAdmin.updateStaff(editing.id, body), false);
      } else {
        const body: StaffCreate = { ...common, username: username.trim(), password, role: role as CreatableRole };
        onSaved(await api.hospitalAdmin.createStaff(body), true);
      }
    } catch (err) {
      setServerError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" required error={errors.fullName}>
          {(p) => <Input {...p} value={fullName} onChange={(e) => setFullName(e.target.value)} />}
        </Field>
        <Field label="Role" required hint={editing ? "Role can't be changed after creation." : undefined}>
          {(p) => (
            <Select {...p} value={role} disabled={!!editing} onChange={(e) => setRole(e.target.value as CreatableRole)}>
              <option value="doctor">Doctor</option>
              <option value="nurse">Nurse / triage</option>
              <option value="receptionist">Receptionist</option>
              {editing && (editing.role === "hospital_admin" || editing.role === "platform_admin") && (
                <option value={editing.role}>{humanize(editing.role)}</option>
              )}
            </Select>
          )}
        </Field>
        <Field label="Username" required={!editing} error={errors.username} hint={editing ? "Usernames are permanent." : undefined}>
          {(p) => (
            <Input
              {...p}
              autoComplete="off"
              autoCapitalize="none"
              value={username}
              disabled={!!editing}
              onChange={(e) => setUsername(e.target.value)}
            />
          )}
        </Field>
        <Field
          label={editing ? "Reset password" : "Initial password"}
          required={!editing}
          error={errors.password}
          hint={editing ? "Leave blank to keep the current password." : "Minimum 8 characters."}
        >
          {(p) => <Input {...p} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
        </Field>
        <Field label="Department" required={isDoctor} error={errors.department}>
          {(p) => (
            <Select {...p} value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
              <option value="">{isDoctor ? "Choose department" : "Not department-specific"}</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                  {d.is_active ? "" : " (inactive)"}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>

      {isDoctor && (
        <fieldset className="rounded-xl border border-slate-200 p-4">
          <legend className="px-1 text-sm font-semibold text-ink-900">Doctor profile (shown publicly as demo data)</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Specialty">{(p) => <Input {...p} value={specialty} onChange={(e) => setSpecialty(e.target.value)} />}</Field>
            <Field label="Qualifications">
              {(p) => <Input {...p} value={qualifications} onChange={(e) => setQualifications(e.target.value)} placeholder="MBBS, MD" />}
            </Field>
            <Field label="Experience (years)" error={errors.experience}>
              {(p) => <Input {...p} inputMode="numeric" value={experience} onChange={(e) => setExperience(e.target.value)} />}
            </Field>
            <Field label="Consultation fee (₹, simulated)" error={errors.fee}>
              {(p) => <Input {...p} inputMode="numeric" value={fee} onChange={(e) => setFee(e.target.value)} />}
            </Field>
            <Field label="Languages" hint="Comma-separated" className="sm:col-span-2">
              {(p) => <Input {...p} value={languages} onChange={(e) => setLanguages(e.target.value)} placeholder="English, Hindi, Telugu" />}
            </Field>
          </div>
        </fieldset>
      )}

      <fieldset className="space-y-3 rounded-xl border border-slate-200 p-4">
        <legend className="px-1 text-sm font-semibold text-ink-900">Enabled capabilities</legend>
        {featureKeys.map((k) => {
          const known = KNOWN_FEATURES.find((f) => f.key === k);
          return (
            <Checkbox
              key={k}
              checked={!!features[k]}
              onChange={(e) => setFeatures({ ...features, [k]: e.target.checked })}
              label={known?.label ?? humanize(k)}
              description={known?.description}
            />
          );
        })}
      </fieldset>

      {serverError && <Alert tone="danger">{serverError}</Alert>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          {editing ? "Save changes" : "Create account"}
        </Button>
      </div>
    </form>
  );
}
