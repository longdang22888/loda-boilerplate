import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAdapter, getAuthorizedConnectorClient } from "@/connectors/registry";
import { appConfig } from "@/config/app";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";

/**
 * Chạy thử 1-click qua `adapter.runTestAction` — mỗi connector tự định nghĩa
 * hành vi test (GSC đọc top keywords, WordPress tạo bài nháp…).
 * Route này không còn biết gì về provider cụ thể.
 */
export async function POST(request: Request) {
  if (!appConfig.features.connectors) {
    return NextResponse.json({ error: "Module connectors đang tắt" }, { status: 404 });
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

  // Nút Test chạy API thật của đối tác: 20 req / 5 phút / user.
  const rl = checkRateLimit(`connectors-test:${user.id}`, {
    limit: 20,
    windowMs: 5 * 60 * 1000,
  });
  if (!rl.ok) return rateLimitResponse(rl.resetAt);

  const body = (await request.json()) as {
    projectId?: string;
    connectionId?: string;
  };
  if (!body.projectId || !body.connectionId) {
    return NextResponse.json(
      { error: "Thiếu projectId hoặc connectionId" },
      { status: 400 }
    );
  }

  try {
    const { provider, client } = await getAuthorizedConnectorClient(
      body.projectId,
      body.connectionId,
      user.id
    );
    const adapter = getAdapter(provider);
    if (!adapter.runTestAction) {
      return NextResponse.json(
        { error: "Connector chưa hỗ trợ chạy thử" },
        { status: 400 }
      );
    }
    const result = await adapter.runTestAction(client);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Lỗi không rõ" },
      { status: 502 }
    );
  }
}
