import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { appConfig } from "@/config/app";
import { PasswordForm, ProfileNameForm } from "./settings-forms";

export const instant = false;

/** Hồ sơ cấp tài khoản: đổi tên, đổi mật khẩu, xem lịch sử credit. */
export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profile }, { data: txns }] = await Promise.all([
    supabase
      .from("profiles")
      .select("email, full_name, plan, credits_balance, plan_expires_at")
      .eq("id", user.id)
      .single(),
    appConfig.features.billing
      ? supabase
          .from("credit_transactions")
          .select("delta, reason, balance_after, created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [] as unknown[] }),
  ]);

  return (
    <div>
      <h1 className="text-xl font-semibold">Settings</h1>

      <section className="mt-4 rounded-md border border-border bg-card p-4 text-sm">
        <div className="font-medium">Tài khoản</div>
        <div className="mt-1 text-muted-foreground">{profile?.email ?? user.email}</div>
        <div className="mt-1 text-muted-foreground">
          Gói: {profile?.plan ?? "free"} · Credit: {profile?.credits_balance ?? 0}
          {profile?.plan_expires_at
            ? ` · Hết hạn: ${new Date(profile.plan_expires_at).toLocaleString("vi-VN")}`
            : ""}
        </div>
        <div className="mt-3 font-medium">Tên hiển thị</div>
        <ProfileNameForm initialName={(profile?.full_name as string) ?? ""} />
        <div className="mt-4 font-medium">Đặt / đổi mật khẩu</div>
        <p className="text-xs text-muted-foreground">
          Áp dụng cho cả tài khoản email và tài khoản Google muốn thêm mật khẩu.
        </p>
        <PasswordForm />
      </section>

      {appConfig.features.billing && (
        <section className="mt-4 rounded-md border border-border bg-card p-4 text-sm">
          <div className="mb-2 font-medium">Lịch sử Credit</div>
          {((txns ?? []) as Array<{
            delta: number;
            reason: string;
            balance_after: number;
            created_at: string;
          }>).length === 0 && (
            <div className="text-muted-foreground">Chưa có giao dịch nào.</div>
          )}
          <ul className="space-y-1">
            {((txns ?? []) as Array<{
              delta: number;
              reason: string;
              balance_after: number;
              created_at: string;
            }>).map((t, i) => (
              <li key={i} className="flex justify-between gap-2">
                <span className="truncate text-muted-foreground">
                  {new Date(t.created_at).toLocaleString("vi-VN")} · {t.reason}
                </span>
                <span className={t.delta > 0 ? "text-green-600" : ""}>
                  {t.delta > 0 ? `+${t.delta}` : t.delta} (→ {t.balance_after})
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
