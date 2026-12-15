import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { appConfig } from "@/config/app";
import { getProjectRole, type ProjectRole } from "@/lib/rbac";
import { ProjectNav } from "@/components/projects/project-nav";
import {
  MembersClient,
  type InvitationRow,
  type MemberRow,
} from "./members-client";

/** Quản trị thành viên project theo RBAC owner/admin/member. */
export default async function MembersPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  if (!appConfig.features.teamRbac) notFound();
  const { projectId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: project } = await supabase
    .from("projects")
    .select("id, name")
    .eq("id", projectId)
    .single();
  if (!project) notFound();

  const admin = createAdminClient();
  const myRole = await getProjectRole(projectId, user.id);
  if (!myRole) notFound();

  const { data: memberRows } = await admin
    .from("project_members")
    .select("user_id, role, profiles(full_name, email)")
    .eq("project_id", projectId)
    .order("created_at", { ascending: true });

  const members: MemberRow[] = ((memberRows ?? []) as Array<{
    user_id: string;
    role: string;
    profiles: { full_name?: string | null; email?: string | null } | null;
  }>).map((m) => ({
    userId: m.user_id,
    email: m.profiles?.email ?? "",
    fullName: m.profiles?.full_name ?? null,
    role: m.role as ProjectRole,
  }));

  let invitations: InvitationRow[] = [];
  if (myRole === "owner" || myRole === "admin") {
    const { data } = await admin
      .from("project_invitations")
      .select("id, email, role, expires_at")
      .eq("project_id", projectId)
      .is("accepted_at", null)
      .order("created_at", { ascending: false });
    invitations = ((data ?? []) as Array<{
      id: string;
      email: string;
      role: string;
      expires_at: string;
    }>).map((i) => ({
      id: i.id,
      email: i.email,
      role: i.role,
      expires_at: i.expires_at,
    }));
  }

  return (
    <div>
      <h1 className="text-xl font-semibold">Members</h1>
      <ProjectNav projectId={projectId} />
      <MembersClient
        projectId={projectId}
        myRole={myRole}
        myUserId={user.id}
        members={members}
        invitations={invitations}
      />
    </div>
  );
}
