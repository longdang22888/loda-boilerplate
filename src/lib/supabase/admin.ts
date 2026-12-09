import { createClient as createSupabaseClient } from "@supabase/supabase-js";

/**
 * Admin (service-role) client — BYPASSES RLS.
 * NEVER import this from a Client Component. Use only in
 * Server Actions / Route Handlers for privileged jobs
 * (connector credential writes, billing webhook updates, cron syncs).
 */
export function createAdminClient() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
}
