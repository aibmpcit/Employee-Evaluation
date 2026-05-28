import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { hasPermission } from "@/lib/rbac";
import { useAuthStore } from "@/state/auth";
import { getErrorMessage } from "@/services/errors";
import { createEmployee, deleteEmployee, listEmployees, updateEmployee, type Employee } from "@/services/employees";
import { listDepartments, type Department } from "@/services/organization";

const schema = z.object({
  employee_no: z.string().min(1, "ID Number is required").max(50),
  full_name: z.string().min(2, "Name is required"),
  department_id: z.string().uuid("Branch is required"),
});

type FormValues = z.infer<typeof schema>;

type ImportRow = { employee_no: string; full_name: string; branch: string };

export function EmployeesPage() {
  const permissions = useAuthStore((s) => s.permissions);
  const canManage = hasPermission(permissions, "employees.manage");

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  const [editing, setEditing] = useState<Employee | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Employee | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importing, setImporting] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { employee_no: "", full_name: "", department_id: "" as any },
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((e) =>
      `${e.employee_no ?? ""} ${e.full_name} ${e.email ?? ""}`.toLowerCase().includes(q),
    );
  }, [employees, query]);

  const departmentNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of departments) map.set(d.id, d.name);
    return map;
  }, [departments]);

  const departmentIdByName = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of departments) map.set(d.name.trim().toLowerCase(), d.id);
    return map;
  }, [departments]);

  async function refresh() {
    try {
      setLoading(true);
      const [e, d] = await Promise.all([listEmployees(), listDepartments()]);
      setEmployees(e);
      setDepartments(d);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function submit(values: FormValues) {
    if (!canManage) return;
    try {
      const department_id = values.department_id;
      if (!department_id) {
        toast.error("Please select a branch.");
        return;
      }
      const payload = {
        employee_no: values.employee_no,
        full_name: values.full_name,
        email: null,
        status: "ACTIVE" as const,
        department_id,
        position_id: null,
        manager_id: null,
        hired_at: null,
      };

      if (editing) {
        await updateEmployee(editing.id, payload);
        toast.success("Employee updated");
      } else {
        await createEmployee(payload);
        toast.success("Employee created");
      }

      setEditing(null);
      form.reset({ employee_no: "", full_name: "", department_id: "" as any });
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  function parseImport(text: string): ImportRow[] {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) return [];

    const rows: ImportRow[] = [];
    for (const line of lines) {
      const parts = line.split(",").map((p) => p.trim());
      if (parts.length < 3) continue;
      const [employee_no, full_name, branch] = parts;
      if (!employee_no || !full_name || !branch) continue;
      rows.push({ employee_no, full_name, branch });
    }
    return rows;
  }

  async function runImport() {
    if (!canManage) return;
    try {
      setImporting(true);
      const rows = parseImport(importText);
      if (rows.length === 0) {
        toast.error("No valid rows found. Use: ID Number,Name,Branch");
        return;
      }

      // Map branch names to existing departments. (Creating departments requires ADMIN.)
      const branchToDeptId = new Map<string, string>();
      const missing = new Set<string>();
      for (const r of rows) {
        const key = r.branch.trim().toLowerCase();
        if (branchToDeptId.has(key)) continue;
        const deptId = departmentIdByName.get(key);
        if (!deptId) {
          missing.add(r.branch.trim());
          continue;
        }
        branchToDeptId.set(key, deptId);
      }

      if (missing.size > 0) {
        toast.error(
          `Missing branch(es): ${Array.from(missing).join(", ")}. Create them first in Organization.`,
        );
        return;
      }

      for (const r of rows) {
        await createEmployee({
          employee_no: r.employee_no,
          full_name: r.full_name,
          email: null,
          status: "ACTIVE",
          department_id: branchToDeptId.get(r.branch.trim().toLowerCase()) ?? null,
          position_id: null,
          manager_id: null,
          hired_at: null,
        });
      }

      toast.success(`Imported ${rows.length} employee(s)`);
      setImportOpen(false);
      setImportText("");
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Employees</h1>
          <p className="text-sm text-muted-foreground">ID Number, Name, and Branch.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => void refresh()}>
            Refresh
          </Button>

          <Dialog open={importOpen} onOpenChange={setImportOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" disabled={!canManage}>
                Import
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>Import employees</DialogTitle>
              </DialogHeader>
              <div className="space-y-2">
                <Label htmlFor="importText">Paste CSV (one per line)</Label>
                <Textarea
                  id="importText"
                  placeholder={`ID Number,Name,Branch\n1001,Juan Dela Cruz,Manila\n1002,Maria Santos,Cebu`}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  className="min-h-[180px]"
                />
                <div className="text-xs text-muted-foreground">
                  Format: <span className="font-medium">ID Number,Name,Branch</span>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setImportOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={() => void runImport()} disabled={importing}>
                  {importing ? "Importing…" : "Import"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog
            open={canManage ? Boolean(editing) : false}
            onOpenChange={(open) => {
              if (!open) {
                setEditing(null);
                form.reset({ employee_no: "", full_name: "", department_id: "" as any });
              }
            }}
          >
            <DialogContent className="max-w-xl">
              <DialogHeader>
                <DialogTitle>Edit employee</DialogTitle>
              </DialogHeader>
              <EmployeeForm
                form={form}
                submitLabel="Save"
                onSubmit={submit}
                departments={departments}
              />
            </DialogContent>
          </Dialog>

          <Dialog>
            <DialogTrigger asChild>
              <Button disabled={!canManage}>Create employee</Button>
            </DialogTrigger>
            <DialogContent className="max-w-xl">
              <DialogHeader>
              <DialogTitle>Create employee</DialogTitle>
            </DialogHeader>
              <EmployeeForm
                form={form}
                submitLabel="Create"
                onSubmit={submit}
                departments={departments}
              />
            </DialogContent>
          </Dialog>

        </div>
      </div>

      <div className="w-full max-w-sm space-y-1">
        <Label htmlFor="employeeSearch">Search</Label>
        <Input
          id="employeeSearch"
          placeholder="ID number or name…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[160px]">ID Number</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Branch</TableHead>
              <TableHead className="w-[180px]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={4} className="py-10 text-center text-muted-foreground">
                  Loading…
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="py-10 text-center text-muted-foreground">
                  No employees yet. Use <span className="font-medium">Create employee</span> or{" "}
                  <span className="font-medium">Import</span>.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="font-medium">{e.employee_no ?? "—"}</TableCell>
                  <TableCell className="font-medium">{e.full_name}</TableCell>
                  <TableCell>
                    {e.department_id ? departmentNameById.get(e.department_id) ?? "—" : "—"}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!canManage}
                        onClick={() => {
                          setEditing(e);
                          form.reset({
                            employee_no: e.employee_no ?? "",
                            full_name: e.full_name,
                            department_id: e.department_id ?? ("" as any),
                          });
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={!canManage}
                        onClick={() => setConfirmDelete(e)}
                      >
                        Delete
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <ConfirmDialog
        open={confirmDelete !== null}
        title="Confirm delete"
        description={
          confirmDelete ? `Delete employee “${confirmDelete.full_name}”? This cannot be undone.` : undefined
        }
        destructive
        confirmLabel="Delete"
        onOpenChange={(open) => {
          if (!open) setConfirmDelete(null);
        }}
        onConfirm={() => {
          const current = confirmDelete;
          if (!current) return;
          void (async () => {
            try {
              await deleteEmployee(current.id);
              toast.success("Deleted");
              setConfirmDelete(null);
              await refresh();
            } catch (err) {
              toast.error(getErrorMessage(err));
            }
          })();
        }}
      />
    </div>
  );
}

function EmployeeForm({
  form,
  submitLabel,
  onSubmit,
  departments,
}: {
  form: ReturnType<typeof useForm<FormValues>>;
  submitLabel: string;
  onSubmit: (values: FormValues) => Promise<void>;
  departments: Department[];
}) {
  return (
    <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
      <div className="space-y-2">
        <Label htmlFor="employee_no">ID Number</Label>
        <Input id="employee_no" placeholder="e.g. 1001" {...form.register("employee_no")} />
        {form.formState.errors.employee_no ? (
          <div className="text-xs text-destructive">{form.formState.errors.employee_no.message}</div>
        ) : null}
      </div>
      <div className="space-y-2">
        <Label htmlFor="full_name">Name</Label>
        <Input id="full_name" placeholder="e.g. Juan Dela Cruz" {...form.register("full_name")} />
        {form.formState.errors.full_name ? (
          <div className="text-xs text-destructive">{form.formState.errors.full_name.message}</div>
        ) : null}
      </div>
      <div className="space-y-2">
        <Label>Branch</Label>
        <Select
          value={form.watch("department_id") || ""}
          onValueChange={(v) => form.setValue("department_id", v as any, { shouldValidate: true })}
        >
          <SelectTrigger>
            <SelectValue placeholder="Select branch" />
          </SelectTrigger>
          <SelectContent>
            {departments.map((d) => (
              <SelectItem key={d.id} value={d.id}>
                {d.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {form.formState.errors.department_id ? (
          <div className="text-xs text-destructive">{form.formState.errors.department_id.message}</div>
        ) : null}
      </div>
      <DialogFooter>
        <Button type="submit">{submitLabel}</Button>
      </DialogFooter>
    </form>
  );
}
