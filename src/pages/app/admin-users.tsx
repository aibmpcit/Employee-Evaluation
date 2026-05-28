import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Role } from "@/lib/rbac";
import { roles } from "@/lib/rbac";
import { getErrorMessage } from "@/services/errors";
import { listDepartments, type Department } from "@/services/organization";
import { adminCreateUser, listUserProfiles, updateUserRole, type UserProfile } from "@/services/users";

const createUserSchema = z
  .object({
    email: z.string().email(),
    full_name: z.string().min(2),
    department_id: z.string().nullable(),
    role: z.enum(roles),
    password: z.string().min(8),
    confirm_password: z.string().min(8),
  })
  .refine((v) => v.password === v.confirm_password, {
    message: "Passwords do not match",
    path: ["confirm_password"],
  });

type CreateUserValues = z.infer<typeof createUserSchema>;

export function AdminUsersPage() {
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const createForm = useForm<CreateUserValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      email: "",
      full_name: "",
      department_id: null,
      role: "MANAGER",
      password: "",
      confirm_password: "",
    },
  });

  async function refresh() {
    try {
      setLoading(true);
      const [u, d] = await Promise.all([listUserProfiles(), listDepartments()]);
      setUsers(u);
      setDepartments(d);
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) =>
      `${u.email ?? ""} ${u.full_name ?? ""} ${u.role ?? ""}`.toLowerCase().includes(q),
    );
  }, [users, query]);

  async function submitCreate(values: CreateUserValues) {
    try {
      setCreating(true);
      await adminCreateUser({
        email: values.email,
        full_name: values.full_name,
        password: values.password,
        role: values.role,
        department_id: values.department_id,
      });
      toast.success("User created");
      createForm.reset();
      setCreateOpen(false);
      await refresh();
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
          <p className="text-sm text-muted-foreground">Manage roles and access.</p>
        </div>
        <div className="flex items-center gap-2">
          <Dialog
            open={createOpen}
            onOpenChange={(open) => {
              setCreateOpen(open);
              if (!open) createForm.reset();
            }}
          >
            <DialogTrigger asChild>
              <Button>Add user</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add user</DialogTitle>
              </DialogHeader>
              <form className="space-y-4" onSubmit={createForm.handleSubmit(submitCreate)}>
                <div className="space-y-2">
                  <Label htmlFor="createBranch">Branch</Label>
                  <Select
                    value={createForm.watch("department_id") ?? "none"}
                    onValueChange={(v) => createForm.setValue("department_id", v === "none" ? null : v)}
                  >
                    <SelectTrigger id="createBranch">
                      <SelectValue placeholder="Select branch" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      {departments.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="createName">Name</Label>
                  <Input id="createName" {...createForm.register("full_name")} />
                  {createForm.formState.errors.full_name ? (
                    <div className="text-xs text-destructive">
                      {createForm.formState.errors.full_name.message}
                    </div>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="createEmail">Email</Label>
                  <Input id="createEmail" type="email" {...createForm.register("email")} />
                  {createForm.formState.errors.email ? (
                    <div className="text-xs text-destructive">
                      {createForm.formState.errors.email.message}
                    </div>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="createRole">Role</Label>
                  <Select
                    value={createForm.watch("role") as string}
                    onValueChange={(v) => createForm.setValue("role", v as Role)}
                  >
                    <SelectTrigger id="createRole">
                      <SelectValue placeholder="Select role" />
                    </SelectTrigger>
                    <SelectContent>
                      {roles.map((r) => (
                        <SelectItem key={r} value={r}>
                          {r}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="createPassword">Password</Label>
                    <Input id="createPassword" type="password" {...createForm.register("password")} />
                    {createForm.formState.errors.password ? (
                      <div className="text-xs text-destructive">
                        {createForm.formState.errors.password.message}
                      </div>
                    ) : null}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="createConfirmPassword">Confirm password</Label>
                    <Input
                      id="createConfirmPassword"
                      type="password"
                      {...createForm.register("confirm_password")}
                    />
                    {createForm.formState.errors.confirm_password ? (
                      <div className="text-xs text-destructive">
                        {createForm.formState.errors.confirm_password.message}
                      </div>
                    ) : null}
                  </div>
                </div>

                <DialogFooter>
                  <Button type="submit" disabled={creating}>
                    {creating ? "Creatingâ€¦" : "Create"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          <Button variant="outline" onClick={() => void refresh()}>
            Refresh
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>User list</CardTitle>
          <CardDescription>Roles are enforced by Supabase RLS and client RBAC.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="w-full max-w-sm space-y-1">
            <Label htmlFor="userSearch">Search</Label>
            <Input
              id="userSearch"
              placeholder="Email, name, role…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Email</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Role</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={3} className="py-8 text-center text-muted-foreground">
                      Loading…
                    </TableCell>
                  </TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="py-8 text-center text-muted-foreground">
                      No users found.
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell className="font-medium">{u.email ?? "—"}</TableCell>
                      <TableCell>{u.full_name ?? "—"}</TableCell>
                      <TableCell>
                        <Select
                          value={u.role ?? ""}
                          onValueChange={(v) => {
                            void (async () => {
                              try {
                                await updateUserRole(u.id, v as Role);
                                toast.success("Role updated");
                                await refresh();
                              } catch (e) {
                                toast.error(getErrorMessage(e));
                              }
                            })();
                          }}
                        >
                          <SelectTrigger className="max-w-[220px]">
                            <SelectValue placeholder="Set role" />
                          </SelectTrigger>
                          <SelectContent>
                            {roles.map((r) => (
                              <SelectItem key={r} value={r}>
                                {r}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
