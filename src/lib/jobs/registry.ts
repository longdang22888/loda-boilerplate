import type { JobHandler, JobRecord } from "./types";

/**
 * Đăng ký handler job mới: thêm 1 entry ở đây.
 * Chỉ giữ handler mẫu "system.echo" cho kiểm thử.
 */
export const jobHandlers: Record<string, JobHandler> = {
  "system.echo": {
    type: "system.echo",
    async run(payload, ctx) {
      await ctx.updateProgress(1, 1, "echo");
      return { echo: (payload as Record<string, unknown>).message ?? null };
    },
  },
};

export function getJobHandler(type: string): JobHandler {
  const handler = jobHandlers[type];
  if (!handler) throw new Error(`Loại job chưa hỗ trợ: ${type}`);
  return handler;
}

export function isSupportedJobType(type: string): boolean {
  return type in jobHandlers;
}

export type { JobRecord };
