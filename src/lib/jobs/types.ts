import type { z } from "zod";

export type JobStatus =
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

/** Bản ghi khớp cột public.background_jobs. */
export type JobRecord = {
  id: string;
  user_id: string;
  project_id: string | null;
  type: string;
  status: JobStatus;
  progress: number;
  total: number;
  message: string | null;
  payload: Record<string, unknown>;
  result: unknown;
  error: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
};

export type JobContext = {
  jobId: string;
  userId: string;
  projectId: string | null;
  updateProgress(
    progress: number,
    total: number,
    message?: string
  ): Promise<void>;
  /** Vòng lặp dài gọi để dừng sớm khi user bấm Hủy. */
  isCancelled(): Promise<boolean>;
};

export type JobHandler<
  TPayload = Record<string, unknown>,
  TResult = unknown,
> = {
  type: string;
  payloadSchema?: z.ZodType<TPayload>;
  run(payload: TPayload, ctx: JobContext): Promise<TResult>;
};

/** Điểm nối để cắm BullMQ/Redis sau này mà không sửa handler hay UI. */
export type JobDispatcher = {
  dispatch(jobId: string): Promise<void>;
};
