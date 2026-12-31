/**
 * Single-admin gate. The address comes from NEXT_PUBLIC_ADMIN_EMAIL and is
 * compared case-insensitively. If the variable is missing, nobody is admin
 * (fails closed). The database enforces the same rule independently through
 * public.is_pulse_admin(), so this check is only a UX and early-rejection layer.
 */
export const ADMIN_EMAIL = (process.env.NEXT_PUBLIC_ADMIN_EMAIL ?? "").trim().toLowerCase();

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!ADMIN_EMAIL || !email) return false;
  return email.trim().toLowerCase() === ADMIN_EMAIL;
}

export const ADMIN_ONLY_NOTICE = "Authorized Admin Access Only — Viewers use private brief links.";
