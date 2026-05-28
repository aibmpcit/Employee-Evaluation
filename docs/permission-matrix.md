# Role Permission Matrix

This app enforces access in two layers:

1) **Supabase RLS** (source of truth)
2) **Client RBAC** (`src/lib/rbac.ts`) for route/action gating

Only two roles exist in this project: `ADMIN` and `MANAGER`.

| Permission | ADMIN | MANAGER |
|---|---:|---:|
| `app.view` | Y | Y |
| `users.manage` | Y | N |
| `audit.read` | Y | N |
| `employees.read` | Y | Y |
| `employees.manage` | Y | N |
| `org.manage` | Y | N |
| `eval.periods.manage` | Y | N |
| `eval.templates.manage` | Y | N |
| `eval.assignments.manage` | Y | N |
| `eval.write` | Y | Y |
| `eval.review` | Y | Y |
| `eval.approve` | Y | N |
| `reports.view` | Y | Y |
| `analytics.view` | Y | Y |

Update `ROLE_PERMISSIONS` in `src/lib/rbac.ts` to match your organization’s policy.

