import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BillingClient } from "@/components/billing/billing-client";

/**
 * Billing cấp TÀI KHOẢN (plan/credit/billing_orders đều gắn user_id).
 * Trang cũ /projects/[projectId]/billing redirect về đây.
 */
export default async function BillingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profile }, { data: orders }] = await Promise.all([
    supabase
      .from("profiles")
      .select("plan, credits_balance, plan_expires_at")
      .eq("id", user.id)
      .single(),
    supabase
      .from("billing_orders")
      .select("order_code, package_id, amount_vnd, status, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  return (
    <div>
      <h1 className="text-xl font-semibold">Billing</h1>
      <BillingClient
        userId={user.id}
        initialProfile={
          profile ?? { plan: "free", credits_balance: 0, plan_expires_at: null }
        }
        initialOrders={orders ?? []}
      />
    </div>
  );
}
