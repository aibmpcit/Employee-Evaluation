# Folder Structure

```
src/
  app/                 routing, layouts, bootstrap
  components/          shared components (ui/, theme/, dialogs)
  lib/                 utilities, env, rbac, supabase client
  pages/               route-level pages (auth/, app/)
  services/            Supabase-backed CRUD services
  state/               Zustand stores (auth, etc.)
  styles/              global styles (Tailwind)
  test/                Vitest setup
supabase/              schema + RLS + seed SQL
docs/                  architecture docs
```

Suggested future additions:
- `src/features/` for domain modules (employees/, evaluations/, reports/) once they grow
- `src/hooks/` for reusable data-loading hooks
- `src/types/` for DB-generated types (e.g., Supabase typegen)

