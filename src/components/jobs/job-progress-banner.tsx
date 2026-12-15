"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { JobRecord, JobStatus } from "@/lib/jobs/types";

const LABELS: Record<JobStatus, string> = {
  queued: "Đang chờ",
  running: "Đang chạy",
  completed: "Hoàn tất",
  failed: "Thất bại",
  cancelled: "Đã hủy",
};

const TERMINAL: JobStatus[] = ["completed", "failed", "cancelled"];

/**
 * Banner tiến trình job dùng chung: realtime UPDATE qua Supabase,
 * nút Hủy khi còn queued/running, tự dọn channel khi xong.
 */
export function JobProgressBanner({
  jobId,
  initialJob,
  onComplete,
}: {
  jobId: string;
  initialJob?: JobRecord;
  onComplete?: (job: JobRecord) => void;
}) {
  const [job, setJob] = useState<JobRecord | null>(initialJob ?? null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();
    const done = (j: JobRecord) => {
      setJob(j);
      if (TERMINAL.includes(j.status)) {
        supabase.removeChannel(channel);
        onComplete?.(j);
      }
    };
    const channel = supabase
      .channel(`job-${jobId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "background_jobs",
          filter: `id=eq.${jobId}`,
        },
        (payload) => {
          if (!cancelled) done(payload.new as JobRecord);
        }
      )
      .subscribe();

    if (!initialJob) {
      fetch(`/api/jobs/${jobId}`)
        .then((r) => r.json())
        .then((d) => {
          if (!cancelled && d.job) done(d.job as JobRecord);
        })
        .catch(() => {
          if (!cancelled) setError("Không tải được trạng thái job");
        });
    }
    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId]);

  async function cancel() {
    setError(null);
    try {
      await fetch(`/api/jobs/${jobId}`, { method: "DELETE" });
    } catch {
      setError("Hủy thất bại — thử lại");
    }
  }

  if (error && !job) return <p className="text-xs text-destructive">{error}</p>;
  if (!job) return <p className="text-xs text-muted-foreground">Đang tải job…</p>;

  const pct =
    job.total > 0 ? Math.min(100, Math.round((job.progress / job.total) * 100)) : null;
  const active = job.status === "queued" || job.status === "running";

  return (
    <div className="rounded-md border border-border bg-card p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">{LABELS[job.status]}</span>
        {active && (
          <button
            type="button"
            onClick={cancel}
            className="rounded border border-border px-2 py-0.5 text-xs hover:bg-muted"
          >
            Hủy
          </button>
        )}
      </div>
      {pct !== null ? (
        <div className="mt-2 h-2 overflow-hidden rounded bg-muted">
          <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
        </div>
      ) : (
        active && <p className="mt-1 text-xs text-muted-foreground">Đang chạy…</p>
      )}
      {job.message && <p className="mt-1 text-xs text-muted-foreground">{job.message}</p>}
      {job.status === "failed" && job.error && (
        <p className="mt-1 text-xs text-destructive">{job.error}</p>
      )}
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}
