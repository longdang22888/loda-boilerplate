import type { SupabaseClient } from "@supabase/supabase-js";
import { PLANS, type PlanId } from "./plans";

export type BillingProfile = {
  plan: string;
  credits_balance: number;
  plan_expires_at: string | null;
};

/** Gói đang free mặc định có credit khởi tạo — đọc 1 chỗ dùng chung. */
export async function getBillingProfile(
  db: SupabaseClient,
  userId: string
): Promise<BillingProfile> {
  const { data, error } = await db
    .from("profiles")
    .select("plan, credits_balance, plan_expires_at")
    .eq("id", userId)
    .single();
  if (error || !data) throw new Error("Không đọc được gói cước");
  return data as BillingProfile;
}

/** Gói trả phí chỉ có hiệu lực khi còn hạn. Hết hạn coi như free. */
export function isPlanActive(p: BillingProfile): boolean {
  if (p.plan === "free") return false;
  if (!(p.plan in PLANS)) return false;
  if (!p.plan_expires_at) return true;
  return new Date(p.plan_expires_at).getTime() > Date.now();
}

export function effectivePlan(p: BillingProfile): PlanId {
  if (isPlanActive(p)) return p.plan as PlanId;
  return "free";
}

/** Chặn tạo project vượt hạn mức gói — gọi trong createProject. */
export async function assertProjectLimit(
  db: SupabaseClient,
  userId: string
): Promise<void> {
  const profile = await getBillingProfile(db, userId);
  const plan = PLANS[effectivePlan(profile)];
  const { count, error } = await db
    .from("projects")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  if ((count ?? 0) >= plan.maxProjects) {
    throw new Error(
      `Gói ${plan.name} giới hạn ${plan.maxProjects} project — nâng gói để tạo thêm`
    );
  }
}

/** Chặn gắn connector vượt hạn mức gói — gọi trong connect/attach actions. */
export async function assertConnectionLimit(
  db: SupabaseClient,
  userId: string,
  projectId: string
): Promise<void> {
  const profile = await getBillingProfile(db, userId);
  const plan = PLANS[effectivePlan(profile)];
  const { count, error } = await db
    .from("project_connections")
    .select("id", { count: "exact", head: true })
    .eq("project_id", projectId);
  if (error) throw new Error(error.message);
  if ((count ?? 0) >= plan.maxConnections) {
    throw new Error(
      `Gói ${plan.name} giới hạn ${plan.maxConnections} connector/project — nâng gói để gắn thêm`
    );
  }
}

/** Trừ credit qua RPC nguyên tử — dùng khi chạy AI (Chặng 3). */
export async function spendCredits(
  admin: SupabaseClient,
  userId: string,
  amount: number,
  reason: string
): Promise<number> {
  const { data, error } = await admin.rpc("spend_credits", {
    p_user_id: userId,
    p_amount: amount,
    p_reason: reason,
  });
  if (error) throw new Error(error.message);
  return data as number;
}
