"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ProjectRole } from "@/lib/rbac";
import {
  inviteMemberAction,
  removeMemberAction,
  revokeInvitationAction,
  updateMemberRoleAction,
} from "@/app/actions/members";

export type MemberRow = {
  userId: string;
  email: string;
  fullName: string | null;
  role: ProjectRole;
};

export type InvitationRow = {
  id: string;
  email: string;
  role: string;
  expires_at: string;
};

function useRun() {
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  return { pending, msg, setMsg, inviteUrl, setInviteUrl, startTransition };
}

/** Quản lý thành viên project: mời (admin+), đổi role (owner), xóa/rời. */
export function MembersClient({
  projectId,
  myRole,
  myUserId,
  members,
  invitations,
}: {
  projectId: string;
  myRole: ProjectRole;
  myUserId: string;
  members: MemberRow[];
  invitations: InvitationRow[];
}) {
  const { pending, msg, setMsg, inviteUrl, setInviteUrl, startTransition } = useRun();
  const isOwner = myRole === "owner";
  const isAdmin = myRole === "owner" || myRole === "admin";

  function run(
    fn: () => Promise<{ error: string | null; data?: Record<string, unknown> | null }>,
    okText: string,
    onData?: (data: Record<string, unknown> | null) => void
  ) {
    setMsg(null);
    setInviteUrl(null);
    startTransition(async () => {
      const res = await fn();
      if (res.error) setMsg(`❌ ${res.error}`);
      else {
        setMsg(`✅ ${okText}`);
        onData?.(res.data ?? null);
      }
    });
  }

  return (
    <div className="mt-4 space-y-4 text-sm">
      {msg && <p className="text-xs">{msg}</p>}

      {isAdmin && (
        <form
          className="rounded-md border border-border bg-card p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            fd.set("projectId", projectId);
            run(() => inviteMemberAction(fd), "Đã tạo lời mời", (d) => {
              if (d?.inviteUrl) setInviteUrl(d.inviteUrl as string);
            });
          }}
        >
          <div className="font-medium">Mời thành viên mới</div>
          <div className="mt-2 flex max-w-xl gap-2">
            <Input name="email" type="email" placeholder="email@company.com" required />
            <select
              name="role"
              defaultValue="member"
              className="rounded-md border border-border bg-card px-2"
            >
              <option value="member">member</option>
              <option value="admin">admin</option>
            </select>
            <Button size="sm" type="submit" disabled={pending}>
              Mời
            </Button>
          </div>
          {inviteUrl && (
            <p className="mt-2 break-all text-xs text-muted-foreground">
              Link mời (copy gửi tay nếu mail chưa tới):{" "}
              <span className="font-mono text-foreground">{inviteUrl}</span>
            </p>
          )}
        </form>
      )}

      <div className="rounded-md border border-border bg-card p-4">
        <div className="font-medium">Thành viên ({members.length})</div>
        <ul className="mt-2 space-y-2">
          {members.map((m) => (
            <li
              key={m.userId}
              className="flex flex-wrap items-center justify-between gap-2 rounded border border-border p-2"
            >
              <span>
                {m.email} {m.fullName ? `(${m.fullName})` : ""}
                <span className="ml-2 text-xs text-muted-foreground">{m.role}</span>
                {m.userId === myUserId && (
                  <span className="ml-1 text-xs text-muted-foreground">(bạn)</span>
                )}
              </span>
              <span className="flex items-center gap-2">
                {isOwner && m.userId !== myUserId && (
                  <select
                    defaultValue={m.role}
                    disabled={pending}
                    onChange={(e) =>
                      run(
                        () =>
                          updateMemberRoleAction(
                            projectId,
                            m.userId,
                            e.target.value as ProjectRole
                          ),
                        "Đã đổi role"
                      )
                    }
                    className="rounded border border-border bg-card px-1 py-0.5 text-xs"
                  >
                    <option value="member">member</option>
                    <option value="admin">admin</option>
                  </select>
                )}
                {(isOwner || m.userId === myUserId || (isAdmin && m.role === "member")) &&
                  !(m.role === "owner" && m.userId === myUserId && members.filter((x) => x.role === "owner").length <= 1) && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={pending}
                      onClick={() =>
                        run(
                          () => removeMemberAction(projectId, m.userId),
                          m.userId === myUserId ? "Đã rời project" : "Đã xóa"
                        )
                      }
                    >
                      {m.userId === myUserId ? "Rời" : "Xóa"}
                    </Button>
                  )}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {isAdmin && invitations.length > 0 && (
        <div className="rounded-md border border-border bg-card p-4">
          <div className="font-medium">Lời mời đang chờ ({invitations.length})</div>
          <ul className="mt-2 space-y-2">
            {invitations.map((inv) => (
              <li
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-border p-2"
              >
                <span>
                  {inv.email}{" "}
                  <span className="text-xs text-muted-foreground">
                    {inv.role} · hết hạn {new Date(inv.expires_at).toLocaleString("vi-VN")}
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={pending}
                  onClick={() => run(() => revokeInvitationAction(projectId, inv.id), "Đã thu hồi")}
                >
                  Thu hồi
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
