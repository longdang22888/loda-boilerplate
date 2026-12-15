"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { PACKAGES, PLANS, type PackageId } from "@/lib/billing/plans";

export type BillingOrder = {
  order_code: string;
  package_id: string;
  amount_vnd: number;
  status: string;
  created_at: string;
};

export type BillingProfileState = {
  plan: string;
  credits_balance: number;
  plan_expires_at: string | null;
};

type ActiveOrder = {
  order_code: string;
  amount_vnd: number;
  package_name: string;
  qr_url: string;
  account_name: string | null;
};

export function BillingClient({
  userId,
  initialProfile,
  initialOrders,
}: {
  userId: string;
  initialProfile: BillingProfileState;
  initialOrders: BillingOrder[];
}) {
  const [orders, setOrders] = useState<BillingOrder[]>(initialOrders);
  const [profile, setProfile] = useState<BillingProfileState>(initialProfile);
  const [active, setActive] = useState<ActiveOrder | null>(null);
  const [buying, setBuying] = useState<PackageId | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Realtime: đơn pending → paid là tự hiện "Đã thanh toán", không cần F5.
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`billing-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "billing_orders",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as BillingOrder;
          if (!row?.order_code) return;
          setOrders((prev) => {
            const rest = prev.filter((o) => o.order_code !== row.order_code);
            return [row, ...rest].slice(0, 10);
          });
          setActive((cur) => {
            if (cur && cur.order_code === row.order_code && row.status === "paid") {
              return null;
            }
            return cur;
          });
          if (row.status === "paid") {
            // Gói/credit mới → đọc lại profile 1 lần.
            supabase
              .from("profiles")
              .select("plan, credits_balance, plan_expires_at")
              .eq("id", userId)
              .single()
              .then(({ data }) => {
                if (data) setProfile(data as BillingProfileState);
              });
          }
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  async function buy(packageId: PackageId) {
    setBuying(packageId);
    setError(null);
    try {
      const res = await fetch("/api/billing/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ package_id: packageId }),
      });
      const json = (await res.json()) as ActiveOrder & { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Tạo đơn thất bại");
      setActive(json);
      setOrders((prev) =>
        [
          {
            order_code: json.order_code,
            package_id: packageId,
            amount_vnd: json.amount_vnd,
            status: "pending",
            created_at: new Date().toISOString(),
          },
          ...prev,
        ].slice(0, 10)
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tạo đơn thất bại");
    } finally {
      setBuying(null);
    }
  }

  const planName =
    profile.plan in PLANS
      ? PLANS[profile.plan as keyof typeof PLANS].name
      : profile.plan;

  return (
    <div className="mt-4 space-y-6">
      <div className="rounded-md border border-border bg-card p-4 text-sm">
        <div className="font-medium text-foreground">
          Gói hiện tại: {planName} — {profile.credits_balance} credit
        </div>
        {profile.plan_expires_at && (
          <div className="text-muted-foreground">
            Hết hạn: {new Date(profile.plan_expires_at).toLocaleString("vi-VN")}
          </div>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {(Object.keys(PACKAGES) as PackageId[]).map((id) => {
          const pkg = PACKAGES[id];
          return (
            <div
              key={id}
              className="rounded-md border border-border bg-card p-4 text-sm"
            >
              <div className="font-medium text-foreground">{pkg.name}</div>
              <div className="mt-1 text-lg font-semibold text-foreground">
                {pkg.priceVnd.toLocaleString("vi-VN")}đ
              </div>
              <p className="mt-1 text-muted-foreground">{pkg.description}</p>
              <button
                type="button"
                disabled={buying !== null}
                onClick={() => buy(id)}
                className="mt-3 w-full rounded-md bg-primary px-3 py-2 text-primary-foreground disabled:opacity-50"
              >
                {buying === id ? "Đang tạo đơn…" : "Mua qua VietQR"}
              </button>
            </div>
          );
        })}
      </div>

      {error && <div className="text-sm text-red-500">{error}</div>}

      {active && (
        <div className="rounded-md border border-border bg-card p-4 text-sm">
          <div className="font-medium text-foreground">
            Quét VietQR để thanh toán {active.amount_vnd.toLocaleString("vi-VN")}đ
            ({active.package_name})
          </div>
          <div className="mt-1 text-muted-foreground">
            Nội dung chuyển khoản (giữ nguyên):{" "}
            <span className="font-mono font-semibold text-foreground">
              {active.order_code}
            </span>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={active.qr_url}
            alt={`VietQR ${active.order_code}`}
            className="mt-3 h-64 w-64 rounded-md border"
          />
          <div className="mt-2 text-muted-foreground">
            Trang tự chuyển trạng thái sau 3–5 giây khi tiền vào — không cần F5.
          </div>
        </div>
      )}

      <div className="rounded-md border border-border bg-card p-4 text-sm">
        <div className="mb-2 font-medium text-foreground">Đơn gần đây</div>
        {orders.length === 0 && (
          <div className="text-muted-foreground">Chưa có đơn nào.</div>
        )}
        <ul className="space-y-1">
          {orders.map((o) => (
            <li key={o.order_code} className="flex justify-between gap-2">
              <span className="font-mono">{o.order_code}</span>
              <span className="text-muted-foreground">
                {o.amount_vnd.toLocaleString("vi-VN")}đ — {o.status}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
