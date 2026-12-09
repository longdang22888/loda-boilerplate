"use client";

import { useState } from "react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { createProject } from "@/app/actions/projects";

export type ProjectItem = { id: string; name: string };

export function ProjectSwitcher({
  projects,
  currentId,
}: {
  projects: ProjectItem[];
  currentId: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function onCreate() {
    setError(null);
    const fd = new FormData();
    fd.set("name", name);
    const res = await createProject(fd);
    if (res.error) {
      setError(res.error);
      return;
    }
    if (res.projectId) {
      setOpen(false);
      setName("");
      window.location.href = `/projects/${res.projectId}/overview`;
    }
  }

  return (
    <div className="relative">
      <button
        className="flex w-full items-center justify-between rounded-md border border-border bg-card px-3 py-2 text-sm"
        onClick={() => setOpen((v) => !v)}
        type="button"
      >
        <span className="truncate">
          {projects.find((p) => p.id === currentId)?.name ?? "Chọn project"}
        </span>
        <span aria-hidden>▾</span>
      </button>
      {open && (
        <div className="absolute z-10 mt-1 w-full rounded-md border border-border bg-card p-2 shadow-lg">
          <div className="max-h-48 overflow-auto">
            {projects.map((p) => (
              <Link
                key={p.id}
                href={`/projects/${p.id}/overview`}
                className={`block rounded px-2 py-1.5 text-sm hover:bg-muted ${
                  p.id === currentId ? "font-semibold" : ""
                }`}
                onClick={() => setOpen(false)}
              >
                {p.name}
              </Link>
            ))}
          </div>
          <div className="mt-2 flex gap-1 border-t border-border pt-2">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Project mới…"
              className="h-8"
            />
            <Button size="sm" type="button" onClick={onCreate}>
              Tạo
            </Button>
          </div>
          {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
        </div>
      )}
    </div>
  );
}
