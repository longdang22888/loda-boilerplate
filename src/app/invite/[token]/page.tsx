import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { appConfig } from "@/config/app";
import { previewInvitationAction } from "@/app/actions/members";
import { AcceptInvitationButton } from "./accept-button";

/** Chấp nhận lời mời project: chưa login → /login?next=, sai email báo rõ. */
export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  if (!appConfig.features.teamRbac) notFound();
  const { token } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/invite/${token}`)}`);
  }

  const preview = await previewInvitationAction(token);
  if (preview.error || !preview.data) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
        <h1 className="text-xl font-semibold">Lời mời không hợp lệ</h1>
        <p className="text-sm text-muted-foreground">{preview.error}</p>
        <Link href="/projects" className="text-sm underline">
          Về Projects
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-xl font-semibold">Lời mời vào project</h1>
      <p className="text-sm text-muted-foreground">
        Project <b>{preview.data.projectName as string}</b> · quyền{" "}
        <b>{preview.data.role as string}</b> · dành cho{" "}
        <b>{preview.data.email as string}</b>
      </p>
      <AcceptInvitationButton token={token} />
    </main>
  );
}
