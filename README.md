# Employee Evaluation System

Vite + React + Tailwind + shadcn/ui frontend with Supabase backend (DB, Auth, Storage, Realtime, RLS).

## Quick start

1) Install deps

`npm install`

2) Configure env

Copy `.env.example` to `.env` and set:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

3) Run

`npm run dev`

## Supabase setup

- Apply everything (schema + RLS + optional seed): `supabase/schema.sql`

## Create default admin

The app cannot safely create an auth user from SQL alone. Use the service-role key with:

1) Fill `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` in `.env`
2) Run: `npm run supabase:create-admin`

This creates:
- email: `admin@admin.com`
- password: `Admin123`
- role: `ADMIN`

## RBAC

- Client permissions live in `src/lib/rbac.ts`
- Permission matrix is documented in `docs/permission-matrix.md`
- Auth flow notes in `docs/auth-flow.md`

## Scripts

- `npm run dev` – dev server
- `npm run build` – production build
- `npm run preview` – preview build
- `npm test` – unit tests (Vitest)
