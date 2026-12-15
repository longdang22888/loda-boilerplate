import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Xác minh project thuộc về user trước mọi thao tác dùng admin client.
 * Dùng admin client để đọc (bypass RLS) nhưng vẫn enforce ownership ở code.
 * Throw khi không có quyền — caller chuyển thành ActionResult 403.
 */
export async function requireProjectOwner(
  admin: SupabaseClient,
  userId: string,
  projectId: string
): Promise<void> {
  if (!projectId) throw new Error("Thiếu projectId");
  const { data, error } = await admin
    .from("projects")
    .select("id")
    .eq("id", projectId)
    .eq("user_id", userId)
    .single();
  if (error || !data) {
    throw new Error("Không có quyền với project này");
  }
}
