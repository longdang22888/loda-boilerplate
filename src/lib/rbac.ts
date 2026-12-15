import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

/** Phân quyền project — SERVER ONLY. Tương thích ngược: nếu chưa có dòng
 * member (migration 0012 chưa chạy), chủ sở hữu ở cột projects.user_id
 * vẫn được coi là owner. */

export type ProjectRole = "member" | "admin" | "owner";

export const ROLE_RANK: Record<ProjectRole, number> = {
  member: 1,
  admin: 2,
  owner: 3,
};

/** Vai trò của user trong project (null = không liên quan). */
export async function getProjectRole(
  projectId: string,
  userId: string
): Promise<ProjectRole | null> {
  const admin = createAdminClient();
  const { data, error: memberError } = await admin
    .from("project_members")
    .select("role")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .single();
  if (data?.role) return (data.role as string) as ProjectRole;

  // Fallback single-owner CHỈ khi bảng members chưa có dữ liệu của project
  // (DB chưa chạy migration 0012) hoặc bảng chưa tồn tại (42P01).
  // Nếu project đã có member mà user không trong đó → null, kể cả khi
  // user từng là người tạo project (đã rời/chuyển owner).
  const { count, error: countError } = await admin
    .from("project_members")
    .select("user_id", { count: "exact", head: true })
    .eq("project_id", projectId);
  const tableMissing =
    memberError?.code === "42P01" || countError?.code === "42P01";
  if ((count ?? 0) > 0 && !tableMissing) return null;

  const { data: project } = await admin
    .from("projects")
    .select("user_id")
    .eq("id", projectId)
    .single();
  if (project && (project.user_id as string) === userId) return "owner";
  return null;
}

/** Throw khi không đủ quyền tối thiểu. */
export async function requireProjectRole(
  projectId: string,
  userId: string,
  minRole: ProjectRole
): Promise<ProjectRole> {
  if (!projectId) throw new Error("Thiếu projectId");
  const role = await getProjectRole(projectId, userId);
  if (!role || ROLE_RANK[role] < ROLE_RANK[minRole]) {
    throw new Error("Không có quyền thực hiện thao tác này");
  }
  return role;
}

/** SHA-256 hex của token mời — chỉ lưu hash, không lưu token thô. */
export function hashInviteToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}
