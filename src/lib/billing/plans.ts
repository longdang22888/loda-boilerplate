/**
 * Nguồn chân lý duy nhất cho giá + giới hạn gói.
 * UI pricing, API tạo đơn, webhook và Feature Gate đều đọc từ đây.
 * Đổi giá/limit chỉ sửa file này (migration ledger không hardcode số).
 */

export type PlanId = "free" | "pro" | "agency";
export type PackageId = "pro" | "agency" | "credits_500";

export type Plan = {
  id: PlanId;
  name: string;
  /** Giá VNĐ cho 1 kỳ (free = 0). */
  priceVnd: number;
  /** Số ngày mỗi kỳ (free = 0 = vĩnh viễn). */
  durationDays: number;
  /** Số project tối đa. */
  maxProjects: number;
  /** Số connector tối đa trong 1 project. */
  maxConnections: number;
  /** Credit cấp mỗi khi mua/gia hạn. */
  creditsGranted: number;
};

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: "free",
    name: "Free",
    priceVnd: 0,
    durationDays: 0,
    maxProjects: 1,
    maxConnections: 2,
    creditsGranted: 100,
  },
  pro: {
    id: "pro",
    name: "Pro",
    priceVnd: 99000,
    durationDays: 30,
    maxProjects: 10,
    maxConnections: 20,
    creditsGranted: 1000,
  },
  agency: {
    id: "agency",
    name: "Agency",
    priceVnd: 299000,
    durationDays: 30,
    maxProjects: 100,
    maxConnections: 200,
    creditsGranted: 5000,
  },
};

export type Package = {
  id: PackageId;
  name: string;
  priceVnd: number;
  /** Plan được kích hoạt khi mua (null = chỉ cộng credit, giữ nguyên plan). */
  plan: PlanId | null;
  durationDays: number;
  credits: number;
  description: string;
};

/** Các gói có thể mua — key trùng `package_id` lưu ở `billing_orders`. */
export const PACKAGES: Record<PackageId, Package> = {
  pro: {
    id: "pro",
    name: "Pro — 30 ngày",
    priceVnd: PLANS.pro.priceVnd,
    plan: "pro",
    durationDays: PLANS.pro.durationDays,
    credits: PLANS.pro.creditsGranted,
    description: "10 project, 20 connector/project, 1.000 credit AI.",
  },
  agency: {
    id: "agency",
    name: "Agency — 30 ngày",
    priceVnd: PLANS.agency.priceVnd,
    plan: "agency",
    durationDays: PLANS.agency.durationDays,
    credits: PLANS.agency.creditsGranted,
    description: "100 project, 200 connector/project, 5.000 credit AI.",
  },
  credits_500: {
    id: "credits_500",
    name: "Nạp 500 credit",
    priceVnd: 49000,
    plan: null,
    durationDays: 0,
    credits: 500,
    description: "Cộng 500 credit, giữ nguyên gói hiện tại.",
  },
};

export function isPurchasablePackage(id: string): id is PackageId {
  return id in PACKAGES;
}
