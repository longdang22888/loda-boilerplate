import { createClient } from "@/lib/supabase/server";

/** SERVER-ONLY: đọc ADMIN_EMAILS (csv) để chặn trang/action admin. */
export function getAdminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  if (getAdminEmails().length === 0) return false;
  return getAdminEmails().includes(email.trim().toLowerCase());
}

/** Throw "Forbidden" khi không phải admin — dùng đầu mọi admin action. */
export async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !isAdminEmail(user.email)) throw new Error("Forbidden");
  return { supabase, user };
}
