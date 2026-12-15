import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { signOAuthState } from "@/lib/crypto";
import { buildGoogleAuthUrl } from "@/lib/google-oauth";
import { getAdapter, isSupportedProvider } from "@/connectors/registry";
import { appConfig } from "@/config/app";

/** Bắt đầu OAuth Google cho mọi connector `oauth2` (tra cứu theo registry). */
export async function GET(request: Request) {
  if (!appConfig.features.connectors) {
    return NextResponse.json({ error: "Module connectors đang tắt" }, { status: 404 });
  }
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId");
  const provider = searchParams.get("provider");

  if (!provider || !isSupportedProvider(provider)) {
    return NextResponse.json({ error: "Provider không hỗ trợ" }, { status: 400 });
  }
  const adapter = getAdapter(provider);
  if (adapter.manifest.authType !== "oauth2" || !adapter.manifest.scopes?.length) {
    return NextResponse.json(
      { error: "Connector này không dùng OAuth" },
      { status: 400 }
    );
  }
  if (!projectId) {
    return NextResponse.json({ error: "Thiếu projectId" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));

  // Đảm bảo project thuộc sở hữu user (RLS chốt dòng, kiểm tra tường minh).
  const { data: project } = await supabase
    .from("projects")
    .select("id")
    .eq("id", projectId)
    .single();
  if (!project) {
    return NextResponse.json({ error: "Project không tồn tại" }, { status: 404 });
  }

  const nonce = crypto.randomUUID();
  const state = signOAuthState({
    userId: user.id,
    projectId,
    provider,
    nonce,
  });

  return NextResponse.redirect(
    buildGoogleAuthUrl({ scopes: adapter.manifest.scopes, state })
  );
}
