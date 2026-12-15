import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { appConfig } from "@/config/app";
import { PLANS, PACKAGES, type Package } from "@/lib/billing/plans";
import { buttonVariants } from "@/components/ui/button";

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <main className="flex min-h-screen flex-col items-center gap-10 p-6 text-center">
      {/* Hero */}
      <section className="mt-10 flex max-w-2xl flex-col items-center gap-4">
        <h1 className="text-4xl font-bold tracking-tight">{appConfig.name}</h1>
        <p className="text-muted-foreground">{appConfig.description}</p>
        <div className="flex gap-3">
          <Link
            href={user ? "/projects" : "/login"}
            className={buttonVariants({ variant: "default" })}
          >
            {user ? "Vào Projects" : "Đăng nhập"}
          </Link>
        </div>
      </section>

      {/* Bảng giá động — ẩn khi tắt billing */}
      {appConfig.features.billing && (
        <section className="w-full max-w-4xl">
          <h2 className="text-2xl font-semibold">Bảng giá</h2>
          <div className="mt-4 grid gap-4 text-left sm:grid-cols-3">
            {(Object.values(PACKAGES) as Package[]).map((pkg) => (
                <div
                  key={pkg.id}
                  className="rounded-md border border-border bg-card p-4 text-sm"
                >
                  <div className="font-medium">{pkg.name}</div>
                  <div className="mt-1 text-xl font-semibold">
                    {pkg.priceVnd.toLocaleString("vi-VN")}đ
                  </div>
                  <p className="mt-1 text-muted-foreground">{pkg.description}</p>
                  <Link
                    href={user ? "/billing" : "/login"}
                    className={buttonVariants({
                      variant: "outline",
                      className: "mt-3 w-full",
                    })}
                  >
                    Mua ngay
                  </Link>
                </div>
              )
            )}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Gói Free: {PLANS.free.maxProjects} project,{" "}
            {PLANS.free.maxConnections} connector/project,{" "}
            {PLANS.free.creditsGranted} credit khởi tạo.
          </p>
        </section>
      )}

      {/* Footer */}
      <footer className="mb-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>
          © {new Date().getFullYear()} {appConfig.legalEntity}
        </span>
        <Link href="/terms" className="underline">
          Điều khoản
        </Link>
        <Link href="/privacy" className="underline">
          Bảo mật
        </Link>
        <Link href="/refund" className="underline">
          Hoàn tiền
        </Link>
        <a href={`mailto:${appConfig.supportEmail}`} className="underline">
          {appConfig.supportEmail}
        </a>
      </footer>
    </main>
  );
}
