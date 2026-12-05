export const ALLOWED_DASHBOARD_EMAILS = [
  'balunithyapriya@gmail.com',
  'sruti9018@gmail.com',
] as const;

export function isAllowedDashboardEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return (ALLOWED_DASHBOARD_EMAILS as readonly string[]).includes(normalized);
}
