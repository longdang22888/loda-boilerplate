import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ProjectNav } from "@/components/projects/project-nav";
import { BillingClient } from "./billing-client";

export default async function BillingPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: project } = await supabase
    .from("projects")
    .select("id, name")
    .eq("id", projectId)
    .single();
  if (!project) notFound();

  const { data: profile } = await supabase
    .from("profiles")
    .select("plan, credits_balance, plan_expires_at")
    .eq("id", user.id)
    .single();

  const { data: orders } = await supabase
    .from("billing_orders")
    .select("order_code, package_id, amount_vnd, status, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(10);

  return (
    <div>
      <h1 className="text-xl font-semibold">Billing</h1>
      <ProjectNav projectId={projectId} />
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
