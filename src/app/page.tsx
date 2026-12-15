import Link from "next/link";
import { appConfig } from "@/config/app";
import { buttonVariants } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-6 text-center">
      <h1 className="text-4xl font-bold tracking-tight">{appConfig.name}</h1>
      <p className="max-w-md text-muted-foreground">{appConfig.tagline}</p>
      <div className="flex gap-3">
        <Link href="/login" className={buttonVariants({ variant: "outline" })}>
          Đăng nhập
        </Link>
      </div>
    </main>
  );
}
