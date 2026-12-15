"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { appConfig } from "@/config/app";
import {
  hashInviteToken,
  requireProjectRole,
  ROLE_RANK,
  type ProjectRole,
} from "@/lib/rbac";
import { sendTransactionalEmail } from "@/lib/email/client";
import { projectInvitationEmail } from "@/lib/email/templates";

export type MemberActionResult = {
  error: string | null;
  data: Record<string, unknown> | null;
};

const MODULE_OFF: MemberActionResult = {
  error: "Module team-rbac đang tắt",
  data: null,
};

const INVITE_TTL_DAYS = 7;

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !user.email) throw new Error("Chưa đăng nhập");
  return user;
}

/** Đếm số owner còn lại — chặn project mồ côi. */
async function countOwners(projectId: string): Promise<number> {
  const { count } = await createAdminClient()
    .from("project_members")
    .select("user_id", { count: "exact", head: true })
    .eq("project_id", projectId)
    .eq("role", "owner");
  return count ?? 0;
}

/** Mời thành viên (admin+) — trả inviteUrl để copy tay khi chưa bật Resend. */
export async function inviteMemberAction(
  formData: FormData
): Promise<MemberActionResult> {
  try {
    if (!appConfig.features.teamRbac) return MODULE_OFF;
    const user = await requireUser();
    const projectId = String(formData.get("projectId") ?? "");
    const parsed = z
      .object({
        email: z.string().trim().toLowerCase().email("Email chưa hợp lệ"),
        role: z.enum(["admin", "member"]),
      })
      .safeParse({
        email: String(formData.get("email") ?? ""),
        role: String(formData.get("role") ?? "member"),
      });
    if (!parsed.success) {
      return {
        error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ",
        data: null,
      };
    }
    await requireProjectRole(projectId, user.id, "admin");

    const admin = createAdminClient();
    // Không mời người đã là thành viên (so theo email trong profiles).
    const { data: memberProfile } = await admin
      .from("profiles")
      .select("id")
      .eq("email", parsed.data.email)
      .single();
    if (memberProfile) {
      const { data: already } = await admin
        .from("project_members")
        .select("user_id")
        .eq("project_id", projectId)
        .eq("user_id", (memberProfile.id as string))
        .single();
      if (already) return { error: "Email đã là thành viên", data: null };
    }

    const rawToken = crypto.randomBytes(32).toString("base64url");
    const { data: invitation, error } = await admin
      .from("project_invitations")
      .insert({
        project_id: projectId,
        email: parsed.data.email,
        role: parsed.data.role,
        token_hash: hashInviteToken(rawToken),
        invited_by: user.id,
        expires_at: new Date(
          Date.now() + INVITE_TTL_DAYS * 24 * 3600 * 1000
        ).toISOString(),
      })
      .select("id")
      .single();
    if (error || !invitation) {
      return { error: error?.message ?? "Tạo lời mời thất bại", data: null };
    }

    const { data: project } = await admin
      .from("projects")
      .select("name")
      .eq("id", projectId)
      .single();
    const base =
      process.env.NEXT_PUBLIC_APP_URL ?? "https://app.yourdomain.com";
    const inviteUrl = `${base}/invite/${rawToken}`;
    try {
      await sendTransactionalEmail({
        userId: user.id,
        to: parsed.data.email,
        kind: "team_invite",
        refKey: invitation.id as string,
        template: projectInvitationEmail({
          projectName: (project?.name as string) ?? "project",
          inviterEmail: user.email ?? "",
          role: parsed.data.role,
          acceptUrl: inviteUrl,
          expiresInDays: INVITE_TTL_DAYS,
        }),
      });
    } catch {
      // Chưa bật Resend → admin copy inviteUrl gửi tay.
    }

    revalidatePath(`/projects/${projectId}/members`);
    return { error: null, data: { inviteUrl } };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Lỗi không rõ",
      data: null,
    };
  }
}

/** Thu hồi lời mời chưa nhận (admin+). */
export async function revokeInvitationAction(
  projectId: string,
  invitationId: string
): Promise<MemberActionResult> {
  try {
    if (!appConfig.features.teamRbac) return MODULE_OFF;
    const user = await requireUser();
    await requireProjectRole(projectId, user.id, "admin");

    const { error } = await createAdminClient()
      .from("project_invitations")
      .delete()
      .eq("id", invitationId)
      .eq("project_id", projectId)
      .is("accepted_at", null);
    if (error) return { error: error.message, data: null };

    revalidatePath(`/projects/${projectId}/members`);
    return { error: null, data: { revoked: invitationId } };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Lỗi không rõ",
      data: null,
    };
  }
}

/** Đổi role thành viên (chỉ owner). Chặn hạ owner cuối cùng. */
export async function updateMemberRoleAction(
  projectId: string,
  targetUserId: string,
  newRole: ProjectRole
): Promise<MemberActionResult> {
  try {
    if (!appConfig.features.teamRbac) return MODULE_OFF;
    const user = await requireUser();
    await requireProjectRole(projectId, user.id, "owner");
    if (newRole === "owner" || (ROLE_RANK[newRole] ?? 0) < 1) {
      return { error: "Role không hợp lệ", data: null };
    }

    const admin = createAdminClient();
    const { data: target } = await admin
      .from("project_members")
      .select("role")
      .eq("project_id", projectId)
      .eq("user_id", targetUserId)
      .single();
    if (!target) return { error: "Thành viên không tồn tại", data: null };
    if ((target.role as string) === "owner" && (await countOwners(projectId)) <= 1) {
      return { error: "Không thể hạ quyền owner cuối cùng", data: null };
    }

    const { error } = await admin
      .from("project_members")
      .update({ role: newRole })
      .eq("project_id", projectId)
      .eq("user_id", targetUserId);
    if (error) return { error: error.message, data: null };

    revalidatePath(`/projects/${projectId}/members`);
    return { error: null, data: { targetUserId, newRole } };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Lỗi không rõ",
      data: null,
    };
  }
}

/**
 * Xóa thành viên / tự rời project.
 * - Tự rời: được, trừ owner cuối cùng.
 * - admin: chỉ xóa được member. owner: xóa được admin và member.
 */
export async function removeMemberAction(
  projectId: string,
  targetUserId: string
): Promise<MemberActionResult> {
  try {
    if (!appConfig.features.teamRbac) return MODULE_OFF;
    const user = await requireUser();
    const selfLeave = targetUserId === user.id;

    const admin = createAdminClient();
    const { data: target } = await admin
      .from("project_members")
      .select("role")
      .eq("project_id", projectId)
      .eq("user_id", targetUserId)
      .single();
    if (!target) return { error: "Thành viên không tồn tại", data: null };
    const targetRole = (target.role as string) as ProjectRole;

    if (!selfLeave) {
      const myRole = await requireProjectRole(projectId, user.id, "member");
      if (myRole === "member") {
        return { error: "Không có quyền thực hiện thao tác này", data: null };
      }
      if (myRole === "admin" && targetRole !== "member") {
        return { error: "Admin chỉ xóa được member", data: null };
      }
      // owner xóa được admin và member.
      if (targetRole === "owner") {
        return { error: "Không thể xóa owner khác", data: null };
      }
    }
    if (targetRole === "owner" && (await countOwners(projectId)) <= 1) {
      return { error: "Owner cuối cùng không thể rời project", data: null };
    }

    const { error } = await admin
      .from("project_members")
      .delete()
      .eq("project_id", projectId)
      .eq("user_id", targetUserId);
    if (error) return { error: error.message, data: null };

    revalidatePath(`/projects/${projectId}/members`);
    return { error: null, data: { removed: targetUserId } };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Lỗi không rõ",
      data: null,
    };
  }
}

/** Chấp nhận lời mời qua RPC nguyên tử — email phải khớp người được mời. */
export async function acceptInvitationAction(
  rawToken: string
): Promise<MemberActionResult> {
  try {
    if (!appConfig.features.teamRbac) return MODULE_OFF;
    const user = await requireUser();

    const { data, error } = await createAdminClient().rpc(
      "accept_project_invitation",
      {
        p_token_hash: hashInviteToken(rawToken.trim()),
        p_user_id: user.id,
        p_user_email: user.email ?? "",
      }
    );
    if (error) return { error: error.message, data: null };

    revalidatePath("/projects");
    return { error: null, data: { projectId: data as string } };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Lỗi không rõ",
      data: null,
    };
  }
}

/** Kiểm tra trạng thái lời mời để render trang /invite (không lộ token). */
export async function previewInvitationAction(
  rawToken: string
): Promise<MemberActionResult> {
  try {
    if (!appConfig.features.teamRbac) return MODULE_OFF;
    const user = await requireUser();

    const { data, error } = await createAdminClient()
      .from("project_invitations")
      .select("email, role, expires_at, accepted_at, project_id, projects(name)")
      .eq("token_hash", hashInviteToken(rawToken.trim()))
      .single();
    if (error || !data) return { error: "Lời mời không tồn tại", data: null };
    if (data.accepted_at) return { error: "Lời mời đã được chấp nhận", data: null };
    if (new Date(data.expires_at as string).getTime() <= Date.now()) {
      return { error: "Lời mời đã hết hạn", data: null };
    }
    if (
      (data.email as string).toLowerCase() !== (user.email ?? "").toLowerCase()
    ) {
      // Không lộ email người được mời cho kẻ cầm link lạ.
      return {
        error: "Lời mời này dành cho một địa chỉ email khác",
        data: null,
      };
    }
    return {
      error: null,
      data: {
        email: data.email,
        role: data.role,
        projectName:
          (data.projects as unknown as { name?: string } | null)?.name ??
          "project",
      },
    };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Lỗi không rõ",
      data: null,
    };
  }
}
