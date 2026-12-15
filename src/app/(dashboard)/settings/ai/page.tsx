import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { appConfig } from "@/config/app";
import { listAiProviderSpecs } from "@/lib/ai/catalog";
import { AiKeysPanel, type AiKeyRow } from "@/components/ai/ai-keys-panel";

export const instant = false;

/** Quản lý BYOK — liệt kê tường minh cột an toàn, không bao giờ select key thô. */
export default async function AiKeysPage() {
  if (!appConfig.features.aiProviders) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: keys } = await supabase
    .from("user_ai_keys")
    .select("id, provider, key_hint, default_model, is_enabled, updated_at")
    .eq("user_id", user.id);

  const specs = listAiProviderSpecs();
  const systemAvailable: Record<string, boolean> = {};
  for (const s of specs) {
    systemAvailable[s.id] = Boolean((process.env[s.envVar] ?? "").trim());
  }

  return (
    <div>
      <h1 className="text-xl font-semibold">AI Keys</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Nhập key riêng (BYOK — miễn phí credit) hoặc dùng System Key (trừ credit
        theo mỗi lần gọi).
      </p>
      <AiKeysPanel
        specs={specs}
        keys={(keys ?? []) as AiKeyRow[]}
        systemAvailable={systemAvailable}
      />
    </div>
  );
}
