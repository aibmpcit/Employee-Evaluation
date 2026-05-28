import { Link, NavLink, Outlet } from "react-router-dom";
import {
  Building2,
  ChevronRight,
  FileText,
  LayoutDashboard,
  LogOut,
  Shield,
  User,
  Users,
} from "lucide-react";

import { ModeToggle } from "@/components/theme/mode-toggle";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { hasPermission, type Permission } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/state/auth";

const nav: Array<{
  to: string;
  label: string;
  icon: any;
  required?: Permission;
  hideForAdmin?: boolean;
}> = [
  { to: "/app", label: "Dashboard", icon: LayoutDashboard },
  { to: "/app/employees", label: "Employees", icon: Users, required: "employees.read" },
  { to: "/app/org", label: "Organization", icon: Building2, required: "org.manage" },
  { to: "/app/evaluations", label: "Evaluations", icon: FileText, required: "eval.write" },
  { to: "/app/profile", label: "Profile", icon: User, hideForAdmin: true },
  { to: "/app/admin/users", label: "Users", icon: Shield, required: "users.manage" },
];

export function AppLayout() {
  const profile = useAuthStore((s) => s.profile);
  const signOut = useAuthStore((s) => s.signOut);
  const permissions = useAuthStore((s) => s.permissions);
  const isAdmin = profile?.role === "ADMIN";

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="border-b bg-background/80 backdrop-blur">
        <div className="flex items-center justify-between gap-4 px-4 py-3">
          <Link className="text-base font-semibold tracking-tight" to="/app">
            Employee Evaluation
          </Link>
          <div className="flex items-center gap-2">
            <div className="hidden text-sm text-muted-foreground sm:block">
              {profile?.full_name ?? profile?.email ?? "Signed in"}
              {profile?.role ? ` • ${profile.role}` : null}
            </div>
            <ModeToggle />
            <Button variant="outline" size="sm" onClick={() => void signOut()}>
              <LogOut className="h-4 w-4" />
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <div className="grid min-h-[calc(100vh-57px)] grid-cols-1 md:grid-cols-[280px_1fr]">
        <aside className="border-r bg-background/80 p-4">
          <div className="space-y-2">
            {nav
              .filter((item) => !(isAdmin && item.hideForAdmin))
              .map((item) => {
              const Icon = item.icon;
              const allowed = !item.required || hasPermission(permissions, item.required);
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/app"}
                  aria-disabled={!allowed}
                  tabIndex={allowed ? 0 : -1}
                  onClick={(e) => {
                    if (!allowed) e.preventDefault();
                  }}
                  className={({ isActive }) => {
                    const base =
                      "group flex items-center justify-between rounded-xl px-4 py-3 text-sm transition-colors";
                    const inactive =
                      "text-muted-foreground hover:bg-muted/60 hover:text-foreground";
                    const active = "bg-emerald-200 text-emerald-950 shadow-sm";
                    const disabled =
                      "cursor-not-allowed opacity-50 hover:bg-transparent hover:text-muted-foreground";
                    return cn(base, isActive && allowed ? active : inactive, !allowed && disabled);
                  }}
                >
                  <div className="flex items-center gap-3">
                    <Icon className="h-5 w-5" />
                    <span className="font-medium">{item.label}</span>
                  </div>
                  <ChevronRight className="h-4 w-4 opacity-0 transition-opacity group-aria-[current=page]:opacity-100 group-hover:opacity-60" />
                </NavLink>
              );
            })}
          </div>
          <Separator className="my-4" />
          <div className="text-xs text-muted-foreground">
            More modules will appear as permissions enable them.
          </div>
        </aside>
        <main className="min-w-0 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
