import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { signOAuthState } from "@/lib/crypto";
import { buildGoogleAuthUrl } from "@/lib/google-oauth";
import { GSC_SCOPES } from "@/connectors/gsc/manifest";

/** Bắt đầu OAuth Google cho connector GSC (Chặng 3: GA4 dùng chung flow này). */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId");
  const provider = searchParams.get("provider");

  if (provider !== "gsc") {
    return NextResponse.json(
      { error: "Provider chưa hỗ trợ — Chặng 3 sẽ thêm GA4" },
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
    provider: "gsc",
    nonce,
  });

  return NextResponse.redirect(
    buildGoogleAuthUrl({ scopes: GSC_SCOPES, state })
  );
}
