import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { appConfig } from "@/config/app";
import { isAdminEmail } from "@/lib/admin-auth";
import { ProjectSwitcher } from "@/components/projects/project-switcher";
import { SignOutButton } from "@/components/projects/sign-out-button";
import { NotificationBell } from "@/components/notifications/notification-bell";

// Dashboard đọc cookies/Supabase mỗi request — chặn prerender.
export const instant = false;

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profile }, { data: projects }] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name, email, plan, credits_balance")
      .eq("id", user.id)
      .single(),
    supabase
      .from("projects")
      .select("id, name")
      .order("created_at", { ascending: true }),
  ]);

  return (
    <div className="flex min-h-screen">
      <aside className="flex w-60 shrink-0 flex-col border-r border-border p-3">
        <div className="mb-2 flex items-center justify-between px-1">
          <span className="text-sm font-semibold">{appConfig.name}</span>
          {appConfig.features.notifications && <NotificationBell userId={user.id} />}
        </div>
        <ProjectSwitcher
          projects={projects ?? []}
          currentId={null}
        />
        <nav className="mt-4 flex flex-col gap-1 text-sm">
          <Link
            href="/projects"
            className="rounded px-2 py-1.5 hover:bg-muted"
          >
            Projects
          </Link>
          {appConfig.features.billing && (
            <Link
              href="/billing"
              className="rounded px-2 py-1.5 hover:bg-muted"
            >
              Billing
            </Link>
          )}
          <Link
            href="/settings"
            className="rounded px-2 py-1.5 hover:bg-muted"
          >
            Settings
          </Link>
          {isAdminEmail(user.email) && (
            <Link
              href="/admin"
              className="rounded px-2 py-1.5 hover:bg-muted"
            >
              Admin
            </Link>
          )}
        </nav>
        <div className="mt-auto rounded-md border border-border bg-card p-3 text-xs">
          <div className="truncate font-medium">
            {profile?.full_name ?? user.email}
          </div>
          <div className="mt-1 text-muted-foreground">
            Gói: {profile?.plan ?? "free"} · Credit:{" "}
            {profile?.credits_balance ?? 0}
          </div>
          <div className="mt-2">
            <SignOutButton />
          </div>
        </div>
      </aside>
      <main className="flex-1 p-6">{children}</main>
    </div>
  );
}
