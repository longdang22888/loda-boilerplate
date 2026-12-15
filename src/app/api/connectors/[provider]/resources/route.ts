import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAdapter, getFreshAccountCredentials } from "@/connectors/registry";
import { appConfig } from "@/config/app";

/** Danh sách resources (verified sites…) của 1 provider_account — chỉ owner. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ provider: string }> }
) {
  if (!appConfig.features.connectors) {
    return NextResponse.json({ error: "Module connectors đang tắt" }, { status: 404 });
  }
  const { provider } = await params;
  const { searchParams } = new URL(request.url);
  const accountId = searchParams.get("accountId");
  if (!accountId) {
    return NextResponse.json({ error: "Thiếu accountId" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  const admin = createAdminClient();
  const { data: account } = await admin
    .from("provider_accounts")
    .select("id, user_id, provider")
    .eq("id", accountId)
    .eq("user_id", user.id)
    .single();
  if (!account || account.provider !== provider) {
    return NextResponse.json({ error: "Không có quyền đọc account này" }, { status: 403 });
  }

  try {
    const { credentials } = await getFreshAccountCredentials(accountId, user.id);
    const adapter = getAdapter(account.provider);
    const resources = await adapter.listResources(credentials);
    return NextResponse.json({ resources });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi không rõ" },
      { status: 502 }
    );
  }
}
