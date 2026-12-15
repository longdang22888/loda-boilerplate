import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { appConfig } from "@/config/app";
import {
  createDownloadUrl,
  deleteStoredFile,
  markFileReady,
} from "@/lib/files/storage";
import { captureError } from "@/lib/logger";

function disabled() {
  return NextResponse.json({ error: "Module storage đang tắt" }, { status: 404 });
}

/** Xác nhận client đã PUT xong → chuyển pending thành ready. */
export async function PATCH(
  _request: Request,
  { params }: { params: Promise<{ fileId: string }> }
) {
  if (!appConfig.features.storage) return disabled();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const { fileId } = await params;
  try {
    await markFileReady(user.id, fileId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Xác nhận thất bại" },
      { status: 400 }
    );
  }
}

/** Signed Download URL 5 phút của chính user. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ fileId: string }> }
) {
  if (!appConfig.features.storage) return disabled();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const { fileId } = await params;
  try {
    const { url, expiresIn } = await createDownloadUrl(user.id, fileId);
    return NextResponse.json({ url, expiresIn });
  } catch (err) {
    captureError(err, { route: "files/download", userId: user.id });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Tạo link tải thất bại" },
      { status: 404 }
    );
  }
}

/** Xóa file của chính user. */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ fileId: string }> }
) {
  if (!appConfig.features.storage) return disabled();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const { fileId } = await params;
  try {
    await deleteStoredFile(user.id, fileId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Xóa file thất bại" },
      { status: 404 }
    );
  }
}
