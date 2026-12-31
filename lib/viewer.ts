import type { ChangeCategory } from "./types";

export const CHANGE_CATEGORIES: ChangeCategory[] = [
  "Data Update",
  "Filter / Scope",
  "Note Correction",
  "Add New Dataset",
];

export interface ViewerIdentity {
  name: string;
  email: string;
  company: string;
  pin: string | null;
}

const key = (token: string) => `pulselens-viewer:${token}`;

/** Remembers the visitor for this browser tab so a refresh doesn't re-prompt. */
export function loadViewer(token: string): ViewerIdentity | null {
  try {
    const raw = window.sessionStorage.getItem(key(token));
    return raw ? (JSON.parse(raw) as ViewerIdentity) : null;
  } catch {
    return null;
  }
}

export function saveViewer(token: string, viewer: ViewerIdentity): void {
  try {
    window.sessionStorage.setItem(key(token), JSON.stringify(viewer));
  } catch {
    /* storage unavailable (private mode): the visitor is simply re-prompted */
  }
}

export function clearViewer(token: string): void {
  try {
    window.sessionStorage.removeItem(key(token));
  } catch {
    /* ignore */
  }
}

export function detectDeviceType(): "Mobile" | "Tablet" | "Desktop" {
  if (typeof navigator === "undefined") return "Desktop";
  const ua = navigator.userAgent || "";
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua)) return "Tablet";
  if (/Mobi|Android|iPhone|iPod/i.test(ua)) return "Mobile";
  return "Desktop";
}

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const FREE_MAIL = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "outlook.com", "hotmail.com",
  "live.com", "icloud.com", "aol.com", "proton.me", "protonmail.com", "gmx.com",
]);

/** Best-effort company label from a work email domain. Free-mail providers are labelled as personal. */
export function companyFromEmail(email: string): string {
  const domain = email.split("@")[1]?.trim().toLowerCase() ?? "";
  if (!domain) return "";
  return FREE_MAIL.has(domain) ? "Personal email" : domain;
}
