import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { appConfig } from "@/config/app";
import { cancelJob } from "@/lib/jobs/runner";

/** Chi tiết 1 job của chính user. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ jobId: string }> }
) {
  if (!appConfig.features.jobs) {
    return NextResponse.json({ error: "Module jobs đang tắt" }, { status: 404 });
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const { jobId } = await params;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("background_jobs")
    .select("*")
    .eq("id", jobId)
    .eq("user_id", user.id)
    .single();
  if (error || !data) {
    return NextResponse.json({ error: "Job không tồn tại" }, { status: 404 });
  }
  return NextResponse.json({ job: data });
}

/** Hủy job đang queued/running của chính user. */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ jobId: string }> }
) {
  if (!appConfig.features.jobs) {
    return NextResponse.json({ error: "Module jobs đang tắt" }, { status: 404 });
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const { jobId } = await params;
  await cancelJob(user.id, jobId);
  return NextResponse.json({ ok: true });
}
