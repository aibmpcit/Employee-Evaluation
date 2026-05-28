# Deployment Notes

## Frontend (Vite)
- Build: `npm run build`
- Output: `dist/`
- Runtime env: Vite env vars are **build-time**. Provide `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` during build.

## Supabase
- Keep privileged operations (invites, bulk imports, PDF generation, scheduled reminders) in **Edge Functions** or a trusted backend.
- Enforce access with **RLS** (inside `supabase/schema.sql`). Client RBAC is only a UX guard.

## Storage (avatars)
- Create a bucket named `avatars` (or change `VITE_SUPABASE_BUCKET_AVATARS`).
- For simplest setup, mark it public. For private buckets, switch to signed URLs.
