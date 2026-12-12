"use client";

import { Pencil, Power, Trash2, UserPlus, Users } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Field";
import { ConfirmDialog } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingBlock } from "@/components/ui/Spinner";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/Table";
import { useToast } from "@/components/ui/Toast";
import { api, errorMessage, type StaffRole, type StaffUser } from "@/lib/api";
import { paramLabel } from "@/lib/format";
import { useApiData } from "@/lib/hooks";
import { ROLE_LABEL, useSession } from "@/lib/session";
import { StaffFormModal } from "./StaffFormModal";

const ROLE_FILTERS: StaffRole[] = ["doctor", "nurse", "receptionist", "hospital_admin"];

export function StaffManagement() {
  const toast = useToast();
  const { session } = useSession();
  const myId = session?.kind === "staff" ? session.user.id : null;
  const [role, setRole] = useState<StaffRole | "">("");
  const staff = useApiData(() => api.hospitalAdmin.staff(role || undefined), [role]);
  const departments = useApiData(() => api.hospitalAdmin.departments(), []);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StaffUser | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "toggle" | "remove"; user: StaffUser } | null>(null);
  const [busy, setBusy] = useState(false);

  const deptName = (id: number | null) => departments.data?.find((d) => d.id === id)?.name ?? "—";

  const runConfirm = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      if (confirm.kind === "remove") {
        await api.hospitalAdmin.removeStaff(confirm.user.id);
        staff.mutate((prev) => prev?.filter((u) => u.id !== confirm.user.id));
        toast.success("Staff removed", `${confirm.user.full_name} was deactivated and removed. Audit history is kept.`);
      } else {
        const updated = await api.hospitalAdmin.updateStaff(confirm.user.id, { is_active: !confirm.user.is_active });
        staff.mutate((prev) => prev?.map((u) => (u.id === updated.id ? updated : u)));
        toast.success(updated.is_active ? "Account activated" : "Account deactivated", updated.full_name);
      }
      setConfirm(null);
    } catch (err) {
      toast.error("Action failed", errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Staff"
        description="Manage doctors, nurses and front-desk accounts for your hospital. All changes are audited."
        actions={
          <Button
            icon={<UserPlus className="size-4" aria-hidden />}
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            Add staff
          </Button>
        }
      />
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3">
          <label htmlFor="role-filter" className="text-sm font-medium text-ink-700">
            Role
          </label>
          <Select id="role-filter" value={role} onChange={(e) => setRole(e.target.value as StaffRole | "")} className="w-auto min-w-44">
            <option value="">All roles</option>
            {ROLE_FILTERS.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </Select>
        </div>
        {staff.loading ? (
          <LoadingBlock />
        ) : staff.error ? (
          <ErrorState error={staff.error} onRetry={staff.reload} />
        ) : !staff.data || staff.data.length === 0 ? (
          <EmptyState icon={<Users className="size-5" aria-hidden />} title="No staff for this filter" />
        ) : (
          <Table>
            <THead>
              <tr>
                <TH>Name</TH>
                <TH>Role</TH>
                <TH>Department</TH>
                <TH>Capabilities</TH>
                <TH>Status</TH>
                <TH className="text-right">Actions</TH>
              </tr>
            </THead>
            <TBody>
              {staff.data.map((u) => {
                const self = u.id === myId;
                const enabled = Object.entries(u.features).filter(([, v]) => v);
                return (
                  <TR key={u.id}>
                    <TD>
                      <p className="font-semibold text-ink-900">{u.full_name}</p>
                      <p className="font-mono text-xs text-ink-500">{u.username}</p>
                    </TD>
                    <TD>
                      {ROLE_LABEL[u.role]}
                      {u.specialty && <span className="block text-xs text-ink-500">{u.specialty}</span>}
                    </TD>
                    <TD>{deptName(u.department_id)}</TD>
                    <TD>
                      {enabled.length === 0 ? (
                        <span className="text-ink-300">—</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {enabled.map(([k]) => (
                            <Badge key={k} tone="sky">
                              {paramLabel(k)}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </TD>
                    <TD>
                      <Badge tone={u.is_active ? "green" : "neutral"}>{u.is_active ? "Active" : "Inactive"}</Badge>
                    </TD>
                    <TD>
                      <div className="flex justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={<Pencil className="size-4" aria-hidden />}
                          onClick={() => {
                            setEditing(u);
                            setFormOpen(true);
                          }}
                          aria-label={`Edit ${u.full_name}`}
                        />
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={self}
                          icon={<Power className="size-4" aria-hidden />}
                          onClick={() => setConfirm({ kind: "toggle", user: u })}
                          aria-label={`${u.is_active ? "Deactivate" : "Activate"} ${u.full_name}`}
                          title={self ? "You can't deactivate yourself" : u.is_active ? "Deactivate" : "Activate"}
                        />
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={self}
                          className="text-red-700 hover:bg-red-50 hover:text-red-800"
                          icon={<Trash2 className="size-4" aria-hidden />}
                          onClick={() => setConfirm({ kind: "remove", user: u })}
                          aria-label={`Remove ${u.full_name}`}
                          title={self ? "You can't remove yourself" : "Remove"}
                        />
                      </div>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
      </Card>

      <StaffFormModal
        open={formOpen}
        editing={editing}
        departments={departments.data ?? []}
        onClose={() => setFormOpen(false)}
        onSaved={(u, created) => {
          setFormOpen(false);
          staff.mutate((prev) => (created ? [...(prev ?? []), u] : prev?.map((x) => (x.id === u.id ? u : x))));
          toast.success(created ? "Account created" : "Changes saved", u.full_name);
        }}
      />

      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        onConfirm={runConfirm}
        busy={busy}
        tone={confirm?.kind === "remove" || confirm?.user.is_active ? "danger" : "primary"}
        title={
          confirm?.kind === "remove"
            ? `Remove ${confirm.user.full_name}?`
            : confirm?.user.is_active
              ? `Deactivate ${confirm?.user.full_name}?`
              : `Activate ${confirm?.user.full_name}?`
        }
        confirmLabel={confirm?.kind === "remove" ? "Remove" : confirm?.user.is_active ? "Deactivate" : "Activate"}
      >
        {confirm?.kind === "remove" ? (
          <p>
            The account is deactivated and marked removed. They can no longer sign in. Their past clinical and audit records
            are kept.
          </p>
        ) : confirm?.user.is_active ? (
          <p>They will be signed out of new requests and can&apos;t sign in until reactivated.</p>
        ) : (
          <p>They will be able to sign in again with their existing password.</p>
        )}
      </ConfirmDialog>
    </>
  );
}
