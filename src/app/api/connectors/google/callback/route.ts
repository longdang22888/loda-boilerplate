import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { encryptJson, verifyOAuthState } from "@/lib/crypto";
import { isSupportedProvider } from "@/connectors/registry";
import { appConfig } from "@/config/app";
import {
  exchangeGoogleCode,
  fetchGoogleUserEmail,
} from "@/lib/google-oauth";

/**
 * OAuth callback — verify state + đối chiếu state.userId với user đăng nhập,
 * đổi code lấy token, mã hóa, upsert `provider_accounts` rồi quay lại UI
 * connectors để chọn site gắn vào project.
 */
export async function GET(request: Request) {
  if (!appConfig.features.connectors) {
    return NextResponse.json({ error: "Module connectors đang tắt" }, { status: 404 });
  }
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));

  const fail = (reason: string) =>
    NextResponse.redirect(
      new URL(`/projects?error=${encodeURIComponent(reason)}`, origin)
    );

  if (!code || !state) return fail("Thiếu code hoặc state");

  try {
    const payload = verifyOAuthState(state);
    if (payload.userId !== user.id) return fail("State không khớp user");
    // DB không còn CHECK provider — validate ở tầng app (registry).
    if (!isSupportedProvider(payload.provider)) return fail("Provider không hỗ trợ");

    const credentials = await exchangeGoogleCode(code);
    const accountLabel = await fetchGoogleUserEmail(credentials.access_token);
    const encrypted = encryptJson(credentials as unknown as Record<string, unknown>);

    const admin = createAdminClient();
    const { data: account, error: upsertError } = await admin
      .from("provider_accounts")
      .upsert(
        {
          user_id: user.id,
          provider: payload.provider,
          account_label: accountLabel,
          encrypted_credentials: encrypted,
          scopes: credentials.scope ? credentials.scope.split(" ") : [],
          status: "connected",
          last_error: null,
        },
        { onConflict: "user_id,provider,account_label" }
      )
      .select("id")
      .single();
    if (upsertError || !account) return fail(upsertError?.message ?? "Lưu token thất bại");

    return NextResponse.redirect(
      new URL(
        `/projects/${payload.projectId}/connectors?connected=${payload.provider}&accountId=${account.id}`,
        origin
      )
    );
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Lỗi OAuth không rõ");
  }
}
