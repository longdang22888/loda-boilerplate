import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { appConfig } from "@/config/app";
import { requireProjectOwner } from "@/lib/authz";
import { isSupportedJobType } from "@/lib/jobs/registry";
import { enqueueJob } from "@/lib/jobs/runner";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { captureError } from "@/lib/logger";

function disabled() {
  return NextResponse.json({ error: "Module jobs đang tắt" }, { status: 404 });
}

/** 20 job gần nhất của user, lọc theo project nếu có. */
export async function GET(request: Request) {
  if (!appConfig.features.jobs) return disabled();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId");
  if (projectId) {
    try {
      await requireProjectOwner(createAdminClient(), user.id, projectId);
    } catch {
      return NextResponse.json(
        { error: "Không có quyền với project này" },
        { status: 403 }
      );
    }
  }

  const admin = createAdminClient();
  let query = admin
    .from("background_jobs")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(20);
  if (projectId) query = query.eq("project_id", projectId);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ jobs: data ?? [] });
}

/** Enqueue job mới — trả 202 ngay, job chạy ở tick kế tiếp. */
export async function POST(request: Request) {
  if (!appConfig.features.jobs) return disabled();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const rl = checkRateLimit(`jobs-enqueue:${user.id}`, {
    limit: 20,
    windowMs: 5 * 60 * 1000,
  });
  if (!rl.ok) return rateLimitResponse(rl.resetAt);

  const body = (await request.json().catch(() => null)) as {
    type?: string;
    projectId?: string | null;
    payload?: Record<string, unknown>;
  } | null;
  if (!body?.type || !isSupportedJobType(body.type)) {
    return NextResponse.json({ error: "Loại job không hỗ trợ" }, { status: 400 });
  }
  if (body.projectId) {
    try {
      await requireProjectOwner(createAdminClient(), user.id, body.projectId);
    } catch {
      return NextResponse.json(
        { error: "Không có quyền với project này" },
        { status: 403 }
      );
    }
  }

  try {
    const job = await enqueueJob({
      userId: user.id,
      projectId: body.projectId ?? null,
      type: body.type,
      payload: body.payload ?? {},
    });
    return NextResponse.json({ job }, { status: 202 });
  } catch (err) {
    captureError(err, { route: "jobs/enqueue", userId: user.id });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Tạo job thất bại" },
      { status: 400 }
    );
  }
}
