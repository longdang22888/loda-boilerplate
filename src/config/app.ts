/**
 * Single Source of Truth khi clone boilerplate thành SaaS mới.
 * Chỉ sửa file này + `.env` + `src/lib/billing/plans.ts` là đủ đổi
 * brand và bật/tắt module. File này KHÔNG import Node API nên
 * dùng được ở cả Client Component (nav, pricing).
 * Prefix mã đơn đọc từ env nằm ở `src/lib/billing/order-code.ts`
 * (server-only) để không lọt `node:crypto` vào client bundle.
 */

export const appConfig = {
  name: "Loda",
  tagline: "SaaS starter kit — Next.js + Supabase + Connector Engine",
  description:
    "Boilerplate SaaS: Auth Google, Project + Connectors, Billing VietQR, deploy tự chủ.",
  lang: "vi",
  /** Đơn vị vận hành + email hỗ trợ — dùng chung cho trang pháp lý và Footer. */
  legalEntity: "Loda",
  supportEmail: "support@yourdomain.com",
  features: {
    connectors: true,
    aiChat: true,
    billing: true,
    jobs: true,
    aiProviders: true,
    storage: true,
    teamRbac: true,
    notifications: true,
  },
} as const;

export type FeatureKey = keyof typeof appConfig.features;

export type ProjectNavSlug = "overview" | "connectors" | "chat" | "members";

export type ProjectNavItem = {
  slug: ProjectNavSlug;
  label: string;
  feature: FeatureKey | null;
};

const PROJECT_NAV_ITEMS: ProjectNavItem[] = [
  { slug: "overview", label: "Overview", feature: null },
  { slug: "connectors", label: "Connectors", feature: "connectors" },
  { slug: "chat", label: "AI Chat", feature: "aiChat" },
  { slug: "members", label: "Members", feature: "teamRbac" },
];

/** Tab trong từng project — tự ẩn module bị tắt trong features. */
export function getProjectNavItems(): ProjectNavItem[] {
  return PROJECT_NAV_ITEMS.filter(
    (it) => it.feature === null || appConfig.features[it.feature]
  );
}
