import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getAuthorizedConnectorClient,
} from "@/connectors/registry";
import type { GscConnectorClient } from "@/connectors/gsc/client";
import type { WordPressConnectorClient } from "@/connectors/wordpress/client";

/**
 * Chạy thử 1 lệnh thật qua connector đã gắn vào project (nút Test 1-click).
 * GSC: đọc top 5 từ khóa 28 ngày (tool read — tự động).
 * WordPress: tạo 1 bài NHÁP (tool write — luôn status draft).
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });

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

    if (provider === "gsc") {
      const gsc = client as GscConnectorClient;
      const { rows } = await gsc.getTopQueries({ days: 28, rowLimit: 5 });
      return NextResponse.json({
        ok: true,
        summary: `GSC: ${rows.length} từ khóa top 28 ngày`,
        rows: rows.map((r) => ({
          query: r.keys?.[0] ?? "",
          clicks: r.clicks,
          impressions: r.impressions,
        })),
      });
    }

    if (provider === "wordpress") {
      const wp = client as WordPressConnectorClient;
      const draft = await wp.createDraftPost({
        title: `Test connector — ${new Date().toISOString()}`,
        content:
          "Bài nháp kiểm tra connector loda-boilerplate (tool write luôn tạo draft).",
      });
      return NextResponse.json({
        ok: true,
        summary: `WordPress: đã tạo bài nháp #${draft.id} (status: ${draft.status})`,
        link: draft.link,
      });
    }

    return NextResponse.json(
      { error: "Provider chưa hỗ trợ test" },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Lỗi không rõ" },
      { status: 502 }
    );
  }
}
