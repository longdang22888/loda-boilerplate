import type { SupabaseClient } from "@supabase/supabase-js";
import { requireProjectRole } from "./rbac";

/**
 * Xác minh project thuộc về user trước mọi thao tác dùng admin client.
 * Giữ nguyên signature `(admin, userId, projectId)` để không gãy caller cũ;
 * bên trong ủy quyền cho RBAC (role owner trong project_members, fallback
 * single-owner khi migration 0012 chưa chạy).
 * Throw khi không có quyền — caller chuyển thành ActionResult 403.
 */
export async function requireProjectOwner(
  _admin: SupabaseClient,
  userId: string,
  projectId: string
): Promise<void> {
  try {
    await requireProjectRole(projectId, userId, "owner");
  } catch {
    throw new Error("Không có quyền với project này");
  }
}
