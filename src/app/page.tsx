import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-6 text-center">
      <h1 className="text-4xl font-bold tracking-tight">loda-boilerplate</h1>
      <p className="max-w-md text-muted-foreground">
        SaaS starter kit cho các app SEO, Marketing, E-commerce &amp; AI Agent —
        Next.js + Supabase + Connector Engine, deploy tự chủ trên Coolify.
      </p>
      <div className="flex gap-3">
        <Link href="/login" className={buttonVariants({ variant: "outline" })}>
          Đăng nhập
        </Link>
      </div>
    </main>
  );
}
