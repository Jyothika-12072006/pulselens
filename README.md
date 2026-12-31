# pulselens

## Admin access

PulseLens is single-admin. Only the account whose email matches `NEXT_PUBLIC_ADMIN_EMAIL` can sign in or read tenant data.

- Set `NEXT_PUBLIC_ADMIN_EMAIL` (for example in `.env.local` and the Vercel project env) alongside the Supabase URL and anon key.
- Sign-in uses an email one-time code on every login (`shouldCreateUser: false`). Public sign-up is disabled in Supabase.
- The database enforces the same rule through `public.is_pulse_admin()` in RLS policies on every table, so the client check is not the only gate.
- Viewers never log in. They open private `/brief/[token]` links, check in with a name and work email (plus the PIN when set), and their visits and change requests are logged for the admin.
