import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdminEmail } from "@/lib/admin-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdjustCreditsForm, ApproveOrderForm } from "./admin-forms";

/**
 * Admin Panel tối giản — ẩn hoàn toàn với non-admin (notFound).
 * Tìm user theo email, duyệt đơn tay, điều chỉnh credit có ghi sổ.
 */
export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (!isAdminEmail(user.email)) notFound();

  const admin = createAdminClient();
  const q = (params.q ?? "").trim();
  const status = params.status ?? "all";

  const [{ data: foundUsers }, { data: orders }] = await Promise.all([
    q
      ? admin
          .from("profiles")
          .select("id, email, full_name, plan, credits_balance, plan_expires_at")
          .ilike("email", `%${q}%`)
          .limit(5)
      : Promise.resolve({ data: [] as unknown[] }),
    (async () => {
      let query = admin
        .from("billing_orders")
        .select("order_code, user_id, package_id, amount_vnd, status, created_at")
        .order("created_at", { ascending: false })
        .limit(20);
      if (status !== "all") query = query.eq("status", status);
      return query;
    })(),
  ]);

  return (
    <div>
      <h1 className="text-xl font-semibold">Admin</h1>

      {/* Khối 1: tìm user + điều chỉnh credit */}
      <section className="mt-4 rounded-md border border-border bg-card p-4 text-sm">
        <div className="font-medium">Tìm user theo email</div>
        <form method="GET" className="mt-2 flex gap-2">
          <Input name="q" defaultValue={q} placeholder="user@company.com" className="max-w-xs" />
          <Button size="sm" type="submit">
            Tìm
          </Button>
        </form>
        {(foundUsers ?? []).map((u) => {
          const p = u as {
            id: string;
            email: string;
            full_name: string | null;
            plan: string;
            credits_balance: number;
            plan_expires_at: string | null;
          };
          return (
            <div key={p.id} className="mt-3 rounded border border-border p-3">
              <div className="font-medium">
                {p.email} {p.full_name ? `(${p.full_name})` : ""}
              </div>
              <div className="text-muted-foreground">
                Gói: {p.plan} · Credit: {p.credits_balance} · Hết hạn:{" "}
                {p.plan_expires_at
                  ? new Date(p.plan_expires_at).toLocaleString("vi-VN")
                  : "—"}
              </div>
              <AdjustCreditsForm userId={p.id} />
            </div>
          );
        })}
      </section>

      {/* Khối 2: đơn gần nhất + duyệt tay */}
      <section className="mt-4 rounded-md border border-border bg-card p-4 text-sm">
        <div className="mb-2 flex items-center gap-2 font-medium">
          Đơn gần nhất
          {(["all", "pending", "paid", "expired"] as const).map((s) => (
            <Link
              key={s}
              href={s === "all" ? "/admin" : `/admin?status=${s}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
              className={`rounded border border-border px-2 py-0.5 text-xs ${status === s ? "bg-accent" : ""}`}
            >
              {s}
            </Link>
          ))}
        </div>
        <ul className="space-y-2">
          {((orders ?? []) as Array<{
            order_code: string;
            package_id: string;
            amount_vnd: number;
            status: string;
            created_at: string;
          }>).map((o) => (
            <li
              key={o.order_code}
              className="flex flex-wrap items-center justify-between gap-2 rounded border border-border p-2"
            >
              <span>
                <span className="font-mono">{o.order_code}</span>{" "}
                <span className="text-muted-foreground">
                  {o.package_id} · {o.amount_vnd.toLocaleString("vi-VN")}đ · {o.status}
                </span>
              </span>
              {o.status === "pending" && <ApproveOrderForm orderCode={o.order_code} />}
            </li>
          ))}
          {(orders ?? []).length === 0 && (
            <li className="text-muted-foreground">Không có đơn nào.</li>
          )}
        </ul>
      </section>
    </div>
  );
}
