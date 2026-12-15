import { createAdminClient } from "@/lib/supabase/admin";
import { captureError, logger } from "@/lib/logger";
import { getJobHandler } from "./registry";
import type {
  JobContext,
  JobDispatcher,
  JobRecord,
} from "./types";

/** Giới hạn chạy đồng thời trên 1 container (đủ cho VPS nhỏ). */
const MAX_CONCURRENT_JOBS = 3;

let running = 0;
const waiting: string[] = [];

/** Dispatcher mặc định v1: hàng đợi in-memory, chạy ở tick kế tiếp. */
export class InProcessDispatcher implements JobDispatcher {
  async dispatch(jobId: string): Promise<void> {
    waiting.push(jobId);
    setImmediate(pump);
  }
}

let defaultDispatcher: JobDispatcher | null = null;

export function getDispatcher(): JobDispatcher {
  if (!defaultDispatcher) defaultDispatcher = new InProcessDispatcher();
  return defaultDispatcher;
}

/** Test/seeding: thay dispatcher. */
export function setDispatcher(d: JobDispatcher | null): void {
  defaultDispatcher = d;
}

function pump(): void {
  while (running < MAX_CONCURRENT_JOBS && waiting.length > 0) {
    const jobId = waiting.shift() as string;
    running++;
    executeJob(jobId).finally(() => {
      running--;
      if (waiting.length > 0) setImmediate(pump);
    });
  }
}

function toRecord(row: Record<string, unknown>): JobRecord {
  return row as unknown as JobRecord;
}

/**
 * Thêm job vào hàng đợi: validate handler + payload, insert `queued`,
 * rồi dispatch non-blocking. API gọi xong trả 202 ngay.
 */
export async function enqueueJob(args: {
  userId: string;
  projectId?: string | null;
  type: string;
  payload?: Record<string, unknown>;
}): Promise<JobRecord> {
  const handler = getJobHandler(args.type);
  let payload: Record<string, unknown> = args.payload ?? {};
  if (handler.payloadSchema) {
    payload = (await handler.payloadSchema.parseAsync(payload)) as Record<
      string,
      unknown
    >;
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("background_jobs")
    .insert({
      user_id: args.userId,
      project_id: args.projectId ?? null,
      type: args.type,
      status: "queued",
      payload,
    })
    .select("*")
    .single();
  if (error || !data) {
    throw new Error(error?.message ?? "Tạo job thất bại");
  }

  const job = toRecord(data as Record<string, unknown>);
  logger.info("jobs.enqueued", {
    jobId: job.id,
    userId: args.userId,
    type: args.type,
  });
  // Non-blocking: API trả 202 ngay, job chạy ở tick kế tiếp.
  void getDispatcher().dispatch(job.id);
  return job;
}

function makeContext(
  admin: ReturnType<typeof createAdminClient>,
  job: JobRecord,
  onTotal: (total: number) => void
): JobContext {
  return {
    jobId: job.id,
    userId: job.user_id,
    projectId: job.project_id,
    async updateProgress(progress: number, total: number, message?: string) {
      onTotal(total);
      await admin
        .from("background_jobs")
        .update({
          progress,
          total,
          message: message ?? null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", job.id);
    },
    async isCancelled() {
      const { data } = await admin
        .from("background_jobs")
        .select("status")
        .eq("id", job.id)
        .single();
      return (data?.status as string) === "cancelled";
    },
  };
}

/**
 * Chạy 1 job: claim nguyên tử (tránh chạy trùng) rồi thực thi.
 * Lỗi handler → `failed`; bị hủy giữa chừng → giữ `cancelled`.
 */
export async function executeJob(jobId: string): Promise<void> {
  const admin = createAdminClient();

  // Claim: chỉ 1 worker giành được job đang queued.
  const { data: claimed } = await admin
    .from("background_jobs")
    .update({
      status: "running",
      started_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", jobId)
    .eq("status", "queued")
    .select("*");
  const rows = (claimed ?? []) as unknown as Record<string, unknown>[];
  if (rows.length === 0) return; // Đã có worker khác nhận hoặc job bị hủy.
  const job = toRecord(rows[0]);

  const handler = getJobHandler(job.type);
  // Snapshot total lúc claim (thường 0) — handler cập nhật qua updateProgress.
  let lastTotal = job.total;
  const ctx = makeContext(admin, job, (total) => {
    lastTotal = total;
  });
  try {
    const result = await handler.run(
      job.payload as Record<string, unknown>,
      ctx
    );
    if (await ctx.isCancelled()) return; // Giữ nguyên cancelled.
    await admin
      .from("background_jobs")
      .update({
        status: "completed",
        result: result as unknown as Record<string, unknown>,
        progress: lastTotal > 0 ? lastTotal : 1,
        total: lastTotal > 0 ? lastTotal : 1,
        finished_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", job.id);
    logger.info("jobs.completed", { jobId: job.id, type: job.type });
  } catch (err) {
    captureError(err, { route: "jobs/runner", jobId: job.id, type: job.type });
    // Không đè trạng thái cancelled nếu user hủy đúng lúc lỗi.
    const { data: current } = await admin
      .from("background_jobs")
      .select("status")
      .eq("id", job.id)
      .single();
    if ((current?.status as string) === "cancelled") return;
    await admin
      .from("background_jobs")
      .update({
        status: "failed",
        error: err instanceof Error ? err.message : "Lỗi không rõ",
        finished_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", job.id);
  }
}

/** User hủy job của mình khi còn queued/running. */
export async function cancelJob(
  userId: string,
  jobId: string
): Promise<boolean> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("background_jobs")
    .update({
      status: "cancelled",
      finished_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", jobId)
    .eq("user_id", userId)
    .in("status", ["queued", "running"])
    .select("id");
  const changed = ((data ?? []) as unknown[]).length > 0;
  if (changed) logger.info("jobs.cancelled", { jobId, userId });
  return changed;
}

/**
 * Dọn job kẹt `running` quá lâu (container restart giữa chừng).
 * Gọi kèm trong cron hằng ngày.
 */
export async function reapStaleJobs(maxAgeMinutes = 30): Promise<number> {
  const admin = createAdminClient();
  const cutoff = new Date(Date.now() - maxAgeMinutes * 60 * 1000).toISOString();
  const { data } = await admin
    .from("background_jobs")
    .update({
      status: "failed",
      error: "Job kẹt quá lâu (worker restart) — gửi lại để chạy tiếp",
      finished_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("status", "running")
    .lt("started_at", cutoff)
    .select("id");
  const count = ((data ?? []) as unknown[]).length;
  if (count > 0) logger.warn("jobs.reaped", { count });
  return count;
}
