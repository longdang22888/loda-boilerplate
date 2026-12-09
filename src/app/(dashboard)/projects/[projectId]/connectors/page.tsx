import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ProjectNav } from "@/components/projects/project-nav";

export const instant = false;

export default async function ConnectorsPage({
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

  const connectors = [
    { id: "gsc", name: "Google Search Console", category: "Google" },
    { id: "ga4", name: "Google Analytics 4", category: "Google" },
    { id: "wordpress", name: "WordPress", category: "Website & Store" },
    { id: "woocommerce", name: "WooCommerce", category: "Website & Store" },
  ];

  return (
    <div>
      <h1 className="text-xl font-semibold">Connectors</h1>
      <ProjectNav projectId={projectId} />
      <p className="mt-4 text-sm text-muted-foreground">
        Card grid + OAuth/Credentials flow sẽ hoàn thiện ở Chặng 2–3. Dưới đây
        là danh sách connector đích theo đặc tả:
      </p>
      <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {connectors.map((c) => (
          <li
            key={c.id}
            className="rounded-md border border-border bg-card p-4"
          >
            <div className="font-medium">{c.name}</div>
            <div className="text-xs text-muted-foreground">{c.category}</div>
            <div className="mt-2 text-xs">Chưa kết nối</div>
          </li>
        ))}
      </ul>
    </div>
  );
}
