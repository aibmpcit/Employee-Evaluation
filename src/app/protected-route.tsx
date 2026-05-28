import { Navigate, Outlet, useLocation } from "react-router-dom";

import { hasPermission, type Permission } from "@/lib/rbac";
import { useAuthStore } from "@/state/auth";

export function ProtectedRoute({ required }: { required?: Permission | Permission[] }) {
  const location = useLocation();
  const status = useAuthStore((s) => s.status);
  const profile = useAuthStore((s) => s.profile);
  const permissions = useAuthStore((s) => s.permissions);

  if (status === "loading" || (status === "signed_in" && !profile)) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-muted-foreground">
        Loading…
      </div>
    );
  }

  if (status !== "signed_in") {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (required && !hasPermission(permissions, required)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <Outlet />;
}
