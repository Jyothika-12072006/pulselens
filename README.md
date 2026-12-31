# pulselens

## Admin access

PulseLens is single-admin. Only the account whose email matches `NEXT_PUBLIC_ADMIN_EMAIL` can sign in or read tenant data.

- Set `NEXT_PUBLIC_ADMIN_EMAIL` (for example in `.env.local` and the Vercel project env) alongside the Supabase URL and anon key.
- Sign-in uses email and password (`signInWithPassword`). Any other email is rejected before Supabase Auth is called. Public sign-up is disabled in Supabase.
- To set or reset the admin password, click "Set / Reset Admin Password" on `/login`. This sends a reset email (`resetPasswordForEmail`) that returns to `/login?mode=reset`, where you choose a new password.
- The database enforces the same rule through `public.is_pulse_admin()` in RLS policies on every table, so the client check is not the only gate.
- Viewers never log in. They open private `/brief/[token]` links and the brief loads in one click. Visitor check-in (name and work email) and the 4-digit PIN are optional toggles, both off by default in Share & Settings. When check-in is on, visits are logged with the viewer's name and email. Views are always counted, and change requests are logged for the admin.
