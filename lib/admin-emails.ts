// The only accounts allowed into the admin dashboard and its API.
// Override with ADMIN_EMAILS in Vercel (comma-separated).
export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ??
    "marapulseafrica@gmail.com,kimaradaniel9@gmail.com,elevatealsolutionsagency@gmail.com")
    .split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}

export function isAdminEmail(email?: string | null): boolean {
  return !!email && adminEmails().includes(email.toLowerCase());
}
