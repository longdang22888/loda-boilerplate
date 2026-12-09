import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ProjectNav } from "@/components/projects/project-nav";

export const instant = false;

export default async function BillingPage({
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
      <h1 className="text-xl font-semibold">Billing</h1>
      <ProjectNav projectId={projectId} />
      <div className="mt-4 rounded-md border border-border bg-card p-6 text-sm text-muted-foreground">
        Gói VNĐ + VietQR (SePay) + Realtime update — Chặng 4. Webhook SePay đã
        verify trong contract (`/api/webhooks/billing`).
      </div>
    </div>
  );
}
