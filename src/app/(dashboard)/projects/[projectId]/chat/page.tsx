import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ProjectNav } from "@/components/projects/project-nav";

export const instant = false;

export default async function ChatPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  const supabase = await createClient();
  const { data: project } = await supabase
    .from("projects")
    .select("id, name")
    .eq("id", projectId)
    .single();

  if (!project) notFound();

  return (
    <div>
      <h1 className="text-xl font-semibold">AI Chat</h1>
      <ProjectNav projectId={projectId} />
      <div className="mt-4 rounded-md border border-border bg-card p-6 text-sm text-muted-foreground">
        Trò chuyện với AI dùng dynamic tools theo connector đang bật.
        Tool ghi dữ liệu luôn yêu cầu xác nhận (Confirmation UI) trước khi chạy.
      </div>
    </div>
  );
}
