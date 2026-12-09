import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function ProjectsPage() {
  const supabase = await createClient();
  const { data: projects } = await supabase
    .from("projects")
    .select("id, name, domain, created_at")
    .order("created_at", { ascending: true });

  return (
    <div>
      <h1 className="text-xl font-semibold">Projects</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Chọn project trong sidebar, hoặc mở nhanh dưới đây.
      </p>
      <ul className="mt-4 flex flex-col gap-2">
        {(projects ?? []).map((p) => (
          <li key={p.id}>
            <Link
              href={`/projects/${p.id}/overview`}
              className="block rounded-md border border-border bg-card p-4 hover:bg-muted"
            >
              <div className="font-medium">{p.name}</div>
              {p.domain && (
                <div className="text-sm text-muted-foreground">{p.domain}</div>
              )}
            </Link>
          </li>
        ))}
      </ul>
      {(projects ?? []).length === 0 && (
        <p className="mt-4 text-sm text-muted-foreground">
          Chưa có project nào — tạo bằng nút "Tạo" trong sidebar.
        </p>
      )}
    </div>
  );
}
