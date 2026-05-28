import { Navigate, Route, Routes } from "react-router-dom";

import { ProtectedRoute } from "@/app/protected-route";
import { AppLayout } from "@/app/layouts/app-layout";
import { AuthLayout } from "@/app/layouts/auth-layout";
import { DashboardPage } from "@/pages/app/dashboard";
import { EmployeesPage } from "@/pages/app/employees";
import { EvaluationsPage } from "@/pages/app/evaluations";
import { OrgPage } from "@/pages/app/org";
import { ProfilePage } from "@/pages/app/profile";
import { UsersPage } from "@/pages/app/users";
import { UnauthorizedPage } from "@/pages/unauthorized";
import { ForgotPasswordPage } from "@/pages/auth/forgot-password";
import { LoginPage } from "@/pages/auth/login";
import { ResetPasswordPage } from "@/pages/auth/reset-password";

export function AppRouter() {
  return (
    <Routes>
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/auth/forgot" element={<ForgotPasswordPage />} />
        <Route path="/auth/reset" element={<ResetPasswordPage />} />
      </Route>

      <Route element={<ProtectedRoute required="app.view" />}>
        <Route element={<AppLayout />}>
          <Route path="/app" element={<DashboardPage />} />

          <Route element={<ProtectedRoute required="employees.read" />}>
            <Route path="/app/employees" element={<EmployeesPage />} />
          </Route>

          <Route element={<ProtectedRoute required="org.manage" />}>
            <Route path="/app/org" element={<OrgPage />} />
          </Route>

          <Route element={<ProtectedRoute required="eval.write" />}>
            <Route path="/app/evaluations" element={<EvaluationsPage />} />
          </Route>

          <Route path="/app/profile" element={<ProfilePage />} />

          <Route element={<ProtectedRoute required="users.manage" />}>
            <Route path="/app/admin/users" element={<UsersPage />} />
          </Route>
        </Route>
      </Route>

      <Route path="/unauthorized" element={<UnauthorizedPage />} />
      <Route path="/" element={<Navigate to="/app" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
