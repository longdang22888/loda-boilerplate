"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { getProjectNavItems } from "@/config/app";

/** Billing đã tách lên cấp tài khoản (/billing) — không còn là tab project. */
const items = getProjectNavItems();

export function ProjectNav({ projectId }: { projectId: string }) {
  const pathname = usePathname();

  return (
    <nav className="mt-4 flex gap-2 text-sm">
      {items.map((it) => {
        const href = `/projects/${projectId}/${it.slug}`;
        const active = pathname?.startsWith(href);
        return (
          <Link
            key={it.slug}
            href={href}
            className={`rounded-md border border-border px-3 py-1.5 ${
              active ? "bg-accent text-accent-foreground" : "hover:bg-muted"
            }`}
          >
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}
