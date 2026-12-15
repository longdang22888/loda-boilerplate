import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { appConfig } from "@/config/app";
import { requireProjectOwner } from "@/lib/authz";
import { createAdminClient } from "@/lib/supabase/admin";
import { createUploadTarget } from "@/lib/files/storage";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { captureError } from "@/lib/logger";

/** Cấp Signed Upload URL — file PUT trực tiếp lên Storage, không qua server. */
export async function POST(request: Request) {
  if (!appConfig.features.storage) {
    return NextResponse.json({ error: "Module storage đang tắt" }, { status: 404 });
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const rl = checkRateLimit(`files-upload:${user.id}`, {
    limit: 30,
    windowMs: 10 * 60 * 1000,
  });
  if (!rl.ok) return rateLimitResponse(rl.resetAt);

  const body = (await request.json().catch(() => null)) as {
    fileName?: string;
    mimeType?: string;
    sizeBytes?: number;
    projectId?: string | null;
  } | null;
  const parsed = z
    .object({
      fileName: z.string().min(1).max(255),
      mimeType: z.string().min(1).max(127),
      sizeBytes: z.number().int().positive(),
      projectId: z.string().uuid().nullish(),
    })
    .safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Thông tin file không hợp lệ" }, { status: 400 });
  }

  if (parsed.data.projectId) {
    try {
      await requireProjectOwner(createAdminClient(), user.id, parsed.data.projectId);
    } catch {
      return NextResponse.json(
        { error: "Không có quyền với project này" },
        { status: 403 }
      );
    }
  }

  try {
    const target = await createUploadTarget({
      userId: user.id,
      projectId: parsed.data.projectId,
      fileName: parsed.data.fileName,
      mimeType: parsed.data.mimeType,
      sizeBytes: parsed.data.sizeBytes,
    });
    return NextResponse.json({
      fileId: target.fileId,
      uploadUrl: target.uploadUrl,
      token: target.token,
    });
  } catch (err) {
    captureError(err, { route: "files/upload-url", userId: user.id });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Tạo upload URL thất bại" },
      { status: 400 }
    );
  }
}
