import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ProjectNav } from "@/components/projects/project-nav";

export const instant = false;

export default async function OverviewPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  const supabase = await createClient();

  const { data: project } = await supabase
    .from("projects")
    .select("id, name, domain, timezone")
    .eq("id", projectId)
    .single();

  if (!project) notFound();

  return (
    <div>
      <h1 className="text-xl font-semibold">{project.name}</h1>
      <p className="text-sm text-muted-foreground">
        {project.domain ?? "Chưa gắn domain"} · {project.timezone}
      </p>
      <ProjectNav projectId={projectId} />
      <div className="mt-6 rounded-md border border-border bg-card p-6 text-sm text-muted-foreground">
        Tổng quan dữ liệu từ các connector đã gắn — khung layout + quyền truy
        cập đã sẵn sàng, widget hiển thị theo từng adapter.
      </div>
    </div>
  );
}
