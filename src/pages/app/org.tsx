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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { hasPermission } from "@/lib/rbac";
import { useAuthStore } from "@/state/auth";
import { getErrorMessage } from "@/services/errors";
import {
  createDepartment,
  createPosition,
  deleteDepartment,
  deletePosition,
  listDepartments,
  listPositions,
  updateDepartment,
  updatePosition,
  type Department,
  type Position,
} from "@/services/organization";

const deptSchema = z.object({
  name: z
    .string()
    .refine((v) => v.trim().length >= 2, { message: "Branch name must be at least 2 characters." }),
  code: z
    .string()
    .optional()
    .or(z.literal(""))
    .refine((v) => {
      const normalized = (v ?? "").trim().toUpperCase();
      return normalized === "" || /^[A-Z0-9_-]{2,12}$/.test(normalized);
    }, {
      message: "Branch code must be 2–12 characters (A–Z, 0–9, _ or -).",
    }),
});

const posSchema = z.object({
  name: z.string().min(2),
});

export function OrgPage() {
  const permissions = useAuthStore((s) => s.permissions);
  const canManage = hasPermission(permissions, "org.manage");

  const [departments, setDepartments] = useState<Department[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [loading, setLoading] = useState(true);

  const [deptQuery, setDeptQuery] = useState("");
  const [posQuery, setPosQuery] = useState("");

  const [deptEditing, setDeptEditing] = useState<Department | null>(null);
  const [posEditing, setPosEditing] = useState<Position | null>(null);
  const [deptCreateOpen, setDeptCreateOpen] = useState(false);
  const [posCreateOpen, setPosCreateOpen] = useState(false);

  const [confirm, setConfirm] = useState<
    | null
    | { kind: "dept"; id: string; name: string }
    | { kind: "pos"; id: string; name: string }
  >(null);

  const deptForm = useForm<z.infer<typeof deptSchema>>({
    resolver: zodResolver(deptSchema),
    defaultValues: { name: "", code: "" },
    mode: "onChange",
    reValidateMode: "onChange",
  });

  const posForm = useForm<z.infer<typeof posSchema>>({
    resolver: zodResolver(posSchema),
    defaultValues: { name: "" },
    mode: "onChange",
    reValidateMode: "onChange",
  });

  async function withTimeout<T>(promise: Promise<T>, ms: number, label: string) {
    const timeout = new Promise<never>((_, reject) => {
      const id = setTimeout(() => {
        clearTimeout(id);
        reject(new Error(`${label} timed out after ${ms / 1000}s`));
      }, ms);
    });
    return (await Promise.race([promise, timeout])) as T;
  }

  const filteredDepartments = useMemo(() => {
    const q = deptQuery.trim().toLowerCase();
    if (!q) return departments;
    return departments.filter((d) => `${d.name} ${d.code ?? ""}`.toLowerCase().includes(q));
  }, [departments, deptQuery]);

  const filteredPositions = useMemo(() => {
    const q = posQuery.trim().toLowerCase();
    if (!q) return positions;
    return positions.filter((p) => p.name.toLowerCase().includes(q));
  }, [positions, posQuery]);

  async function refresh() {
    try {
      setLoading(true);
      const [d, p] = await Promise.all([listDepartments(), listPositions()]);
      setDepartments(d);
      setPositions(p);
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function submitDept(values: z.infer<typeof deptSchema>) {
    try {
      const input = {
        name: values.name.trim(),
        code: values.code ? values.code.trim().toUpperCase() : null,
      };

      const duplicateName = departments.find(
        (d) =>
          d.id !== deptEditing?.id &&
          d.name.trim().toLowerCase() === input.name.trim().toLowerCase(),
      );
      if (duplicateName) {
        toast.error("A branch with that name already exists.");
        return;
      }

      const normalizedCode = input.code?.trim().toUpperCase() ?? null;
      const duplicateCode =
        normalizedCode &&
        departments.find(
          (d) =>
            d.id !== deptEditing?.id &&
            (d.code ?? "").trim().toUpperCase() === normalizedCode,
        );
      if (duplicateCode) {
        toast.error("A branch with that code already exists.");
        return;
      }

      if (deptEditing) {
        await withTimeout(updateDepartment(deptEditing.id, input), 15000, "Saving branch");
        toast.success("Branch updated");
      } else {
        await withTimeout(createDepartment(input), 15000, "Saving branch");
        toast.success("Branch created");
      }
      setDeptEditing(null);
      setDeptCreateOpen(false);
      setDeptQuery("");
      deptForm.reset({ name: "", code: "" });
      await withTimeout(refresh(), 15000, "Refreshing branches");
    } catch (e) {
      toast.error(`Failed to save branch: ${getErrorMessage(e)}`);
    }
  }

  async function submitPos(values: z.infer<typeof posSchema>) {
    try {
      const input = { name: values.name };
      if (posEditing) {
        await withTimeout(updatePosition(posEditing.id, input), 15000, "Saving position");
        toast.success("Position updated");
      } else {
        await withTimeout(createPosition(input), 15000, "Saving position");
        toast.success("Position created");
      }
      setPosEditing(null);
      setPosCreateOpen(false);
      setPosQuery("");
      posForm.reset({ name: "" });
      await withTimeout(refresh(), 15000, "Refreshing positions");
    } catch (e) {
      toast.error(`Failed to save position: ${getErrorMessage(e)}`);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Organization</h1>
        <p className="text-sm text-muted-foreground">Branches and positions.</p>
      </div>

      <Tabs defaultValue="branches">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="branches">Branches</TabsTrigger>
            <TabsTrigger value="positions">Positions</TabsTrigger>
          </TabsList>
          <Button variant="outline" onClick={() => void refresh()}>
            Refresh
          </Button>
        </div>

        <TabsContent value="branches" className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="w-full max-w-sm space-y-1">
              <Label htmlFor="deptSearch">Search</Label>
              <Input
                id="deptSearch"
                placeholder="Branch name…"
                value={deptQuery}
                onChange={(e) => setDeptQuery(e.target.value)}
              />
            </div>

            <Dialog
              open={canManage ? Boolean(deptEditing) : false}
              onOpenChange={(open) => {
                if (!open) {
                  setDeptEditing(null);
                  deptForm.reset({ name: "", code: "" });
                }
              }}
            >
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Edit branch</DialogTitle>
                </DialogHeader>
                <form className="space-y-4" onSubmit={deptForm.handleSubmit(submitDept)}>
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="deptNameEdit">Branch name</Label>
                      <Input id="deptNameEdit" {...deptForm.register("name")} />
                      {deptForm.formState.errors.name ? (
                        <div className="text-xs text-destructive">
                          {deptForm.formState.errors.name.message}
                        </div>
                      ) : null}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="deptCodeEdit">Branch code</Label>
                      <Input id="deptCodeEdit" {...deptForm.register("code")} />
                      {deptForm.formState.errors.code ? (
                        <div className="text-xs text-destructive">
                          {deptForm.formState.errors.code.message}
                        </div>
                      ) : null}
                    </div>
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setDeptEditing(null)}>
                      Cancel
                    </Button>
                    <Button type="submit">Save</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>

            {canManage ? (
              <Dialog
                open={deptCreateOpen}
                onOpenChange={(open) => {
                  setDeptCreateOpen(open);
                  if (!open) deptForm.reset({ name: "", code: "" });
                }}
              >
                <DialogTrigger asChild>
                  <Button>Create branch</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Create branch</DialogTitle>
                  </DialogHeader>
                  <form className="space-y-4" onSubmit={deptForm.handleSubmit(submitDept)}>
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor="deptName">Branch name</Label>
                        <Input id="deptName" {...deptForm.register("name")} />
                        {deptForm.formState.errors.name ? (
                          <div className="text-xs text-destructive">
                            {deptForm.formState.errors.name.message}
                          </div>
                        ) : null}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="deptCode">Branch code</Label>
                        <Input id="deptCode" {...deptForm.register("code")} />
                        {deptForm.formState.errors.code ? (
                          <div className="text-xs text-destructive">
                            {deptForm.formState.errors.code.message}
                          </div>
                        ) : null}
                      </div>
                    </div>
	                    <DialogFooter>
	                      <Button
	                        type="submit"
	                        disabled={!deptForm.formState.isValid || deptForm.formState.isSubmitting}
	                      >
	                        Create
	                      </Button>
	                    </DialogFooter>
	                  </form>
	                </DialogContent>
	              </Dialog>
            ) : null}
          </div>

          <div className="rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Branch name</TableHead>
                  <TableHead>Branch code</TableHead>
                  <TableHead className="w-[160px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={3} className="py-8 text-center text-muted-foreground">
                      Loading…
                    </TableCell>
                  </TableRow>
                ) : filteredDepartments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="py-8 text-center text-muted-foreground">
                      No branches found.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredDepartments.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="font-medium">{d.name}</TableCell>
                      <TableCell>{d.code ?? "â€”"}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!canManage}
                            onClick={() => {
                              setDeptEditing(d);
                              deptForm.reset({ name: d.name, code: d.code ?? "" });
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={!canManage}
                            onClick={() => setConfirm({ kind: "dept", id: d.id, name: d.name })}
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
        </TabsContent>

        <TabsContent value="positions" className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="w-full max-w-sm space-y-1">
              <Label htmlFor="posSearch">Search</Label>
              <Input
                id="posSearch"
                placeholder="Position name…"
                value={posQuery}
                onChange={(e) => setPosQuery(e.target.value)}
              />
            </div>

            <Dialog
              open={canManage ? Boolean(posEditing) : false}
              onOpenChange={(open) => {
                if (!open) {
                  setPosEditing(null);
                  posForm.reset({ name: "" });
                }
              }}
            >
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Edit position</DialogTitle>
                </DialogHeader>
                <form className="space-y-4" onSubmit={posForm.handleSubmit(submitPos)}>
                  <div className="space-y-2">
                    <Label htmlFor="posNameEdit">Name</Label>
                    <Input id="posNameEdit" {...posForm.register("name")} />
                    {posForm.formState.errors.name ? (
                      <div className="text-xs text-destructive">
                        {posForm.formState.errors.name.message}
                      </div>
                    ) : null}
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => setPosEditing(null)}>
                      Cancel
                    </Button>
                    <Button type="submit">Save</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>

            {canManage ? (
              <Dialog
                open={posCreateOpen}
                onOpenChange={(open) => {
                  setPosCreateOpen(open);
                  if (!open) posForm.reset({ name: "" });
                }}
              >
                <DialogTrigger asChild>
                  <Button>Create position</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Create position</DialogTitle>
                  </DialogHeader>
                  <form className="space-y-4" onSubmit={posForm.handleSubmit(submitPos)}>
                    <div className="space-y-2">
                      <Label htmlFor="posName">Name</Label>
                      <Input id="posName" {...posForm.register("name")} />
                      {posForm.formState.errors.name ? (
                        <div className="text-xs text-destructive">
                          {posForm.formState.errors.name.message}
                        </div>
                      ) : null}
                    </div>
                    <DialogFooter>
                      <Button type="submit">Create</Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            ) : null}
          </div>

          <div className="rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead className="w-[160px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={2} className="py-8 text-center text-muted-foreground">
                      Loading…
                    </TableCell>
                  </TableRow>
                ) : filteredPositions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={2} className="py-8 text-center text-muted-foreground">
                      No positions found.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredPositions.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">{p.name}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!canManage}
                            onClick={() => {
                              setPosEditing(p);
                              posForm.reset({ name: p.name });
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={!canManage}
                            onClick={() => setConfirm({ kind: "pos", id: p.id, name: p.name })}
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
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={confirm !== null}
        title="Confirm delete"
        description={
          confirm
            ? `Delete ${confirm.kind === "dept" ? "branch" : "position"} “${confirm.name}”? This cannot be undone.`
            : undefined
        }
        destructive
        confirmLabel="Delete"
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        onConfirm={() => {
          const current = confirm;
          if (!current) return;
          void (async () => {
            try {
              if (current.kind === "dept") await deleteDepartment(current.id);
              else await deletePosition(current.id);
              toast.success("Deleted");
              setConfirm(null);
              await refresh();
            } catch (e) {
              toast.error(getErrorMessage(e));
            }
          })();
        }}
      />
    </div>
  );
}
