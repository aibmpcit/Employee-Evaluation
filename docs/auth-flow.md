# Authentication Flow (Supabase)

## Login
- `POST /auth/v1/token?grant_type=password` via `supabase.auth.signInWithPassword`
- Session is persisted in local storage by `@supabase/supabase-js`
- `src/state/auth.ts` listens for auth state changes and loads `profiles`

## Password reset
- `Forgot password` triggers `supabase.auth.resetPasswordForEmail(email, { redirectTo })`
- User clicks email link and lands on `/auth/reset`
- `supabase.auth.getSession()` processes the recovery token in the URL
- User sets a new password via `supabase.auth.updateUser({ password })`

## Roles
- User role is stored in `public.profiles.role`
- RLS uses `public.current_role()` (see `supabase/schema.sql`)
