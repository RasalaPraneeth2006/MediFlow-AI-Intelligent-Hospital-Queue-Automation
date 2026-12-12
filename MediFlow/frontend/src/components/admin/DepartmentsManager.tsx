"use client";

import { Building2, Check, Pencil, Plus, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { EmptyState, ErrorState } from "@/components/ui/EmptyState";
import { Field, Input } from "@/components/ui/Field";
import { PageHeader } from "@/components/ui/PageHeader";
import { LoadingBlock } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { api, errorMessage, type Department } from "@/lib/api";
import { useApiData } from "@/lib/hooks";

export function DepartmentsManager() {
  const toast = useToast();
  const depts = useApiData(() => api.hospitalAdmin.departments(), []);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [rowBusy, setRowBusy] = useState<number | null>(null);

  const replace = (d: Department) => depts.mutate((prev) => prev?.map((x) => (x.id === d.id ? d : x)));

  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setNameError("Enter a department name.");
      return;
    }
    setNameError(null);
    setBusy(true);
    try {
      const d = await api.hospitalAdmin.createDepartment(name.trim());
      depts.mutate((prev) => [...(prev ?? []), d]);
      setName("");
      toast.success("Department added", d.name);
    } catch (err) {
      setNameError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const update = async (d: Department, body: { name?: string; is_active?: boolean }) => {
    setRowBusy(d.id);
    try {
      replace(await api.hospitalAdmin.updateDepartment(d.id, body));
      setEditingId(null);
      toast.success("Department updated");
    } catch (err) {
      toast.error("Update failed", errorMessage(err));
    } finally {
      setRowBusy(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Departments"
        description="Departments drive check-in, queues and doctor assignment. Deactivate instead of deleting to keep history intact."
      />
      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <Card className="lg:self-start">
          <CardHeader title="Add department" icon={<Plus className="size-5" aria-hidden />} />
          <CardBody>
            <form onSubmit={create} noValidate className="space-y-3">
              <Field label="Name" required error={nameError}>
                {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Dermatology" />}
              </Field>
              <Button type="submit" loading={busy}>
                Add department
              </Button>
            </form>
          </CardBody>
        </Card>
        <Card>
          {depts.loading ? (
            <LoadingBlock />
          ) : depts.error ? (
            <ErrorState error={depts.error} onRetry={depts.reload} />
          ) : !depts.data || depts.data.length === 0 ? (
            <EmptyState icon={<Building2 className="size-5" aria-hidden />} title="No departments yet" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {depts.data.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  {editingId === d.id ? (
                    <form
                      className="flex flex-1 items-center gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (editName.trim().length >= 2) update(d, { name: editName.trim() });
                      }}
                    >
                      <label htmlFor={`dept-${d.id}`} className="sr-only">
                        Department name
                      </label>
                      <Input id={`dept-${d.id}`} value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus className="max-w-xs" />
                      <Button type="submit" size="sm" loading={rowBusy === d.id} icon={<Check className="size-4" aria-hidden />} aria-label="Save name" />
                      <Button size="sm" variant="ghost" onClick={() => setEditingId(null)} icon={<X className="size-4" aria-hidden />} aria-label="Cancel" />
                    </form>
                  ) : (
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-ink-900">{d.name}</p>
                      <Badge tone={d.is_active ? "green" : "neutral"}>{d.is_active ? "Active" : "Inactive"}</Badge>
                    </div>
                  )}
                  {editingId !== d.id && (
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Pencil className="size-4" aria-hidden />}
                        onClick={() => {
                          setEditingId(d.id);
                          setEditName(d.name);
                        }}
                      >
                        Rename
                      </Button>
                      <Button size="sm" variant="secondary" loading={rowBusy === d.id} onClick={() => update(d, { is_active: !d.is_active })}>
                        {d.is_active ? "Deactivate" : "Activate"}
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
