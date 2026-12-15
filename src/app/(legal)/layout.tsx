import Link from "next/link";
import { appConfig } from "@/config/app";

/** Khung trang pháp lý — gọn, dễ đọc, quay về trang chủ. */
export default function LegalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-3xl p-6">
      <Link href="/" className="text-sm underline">
        ← {appConfig.name}
      </Link>
      <article className="prose-sm mt-4 space-y-3 text-sm leading-relaxed">
        {children}
      </article>
      <footer className="mt-8 border-t border-border pt-4 text-xs text-muted-foreground">
        {appConfig.legalEntity} · Liên hệ:{" "}
        <a href={`mailto:${appConfig.supportEmail}`} className="underline">
          {appConfig.supportEmail}
        </a>
      </footer>
    </main>
  );
}
