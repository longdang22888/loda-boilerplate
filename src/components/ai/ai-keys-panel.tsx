"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AiProviderSpec } from "@/lib/ai/types";
import {
  deleteAiKeyAction,
  saveAiKeyAction,
  toggleAiKeyAction,
} from "@/app/actions/ai-keys";

export type AiKeyRow = {
  id: string;
  provider: string;
  key_hint: string;
  default_model: string | null;
  is_enabled: boolean;
  updated_at: string;
};

/**
 * Quản lý BYOK theo từng provider: hiện trạng thái (BYOK / System Key),
 * form nhập key, bật/tắt, xóa.
 */
export function AiKeysPanel({
  specs,
  keys,
  systemAvailable,
}: {
  specs: AiProviderSpec[];
  keys: AiKeyRow[];
  /** provider nào có system key env (boolean — không lộ key ra client). */
  systemAvailable: Record<string, boolean>;
}) {
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  function run(fn: () => Promise<{ error: string | null }>, okText: string) {
    setMsg(null);
    startTransition(async () => {
      const res = await fn();
      setMsg(res.error ? `❌ ${res.error}` : `✅ ${okText}`);
    });
  }

  return (
    <div className="mt-4 space-y-3">
      {msg && <p className="text-xs">{msg}</p>}
      {specs.map((spec) => {
        const row = keys.find((k) => k.provider === spec.id);
        const usingByok = row?.is_enabled ?? false;
        return (
          <div
            key={spec.id}
            className="rounded-md border border-border bg-card p-4 text-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-medium">{spec.name}</div>
              <span className="text-xs text-muted-foreground">
                {usingByok
                  ? `BYOK: ${row?.key_hint} · model ${row?.default_model ?? spec.defaultChatModel}`
                  : systemAvailable[spec.id]
                    ? `System Key · model ${spec.defaultChatModel}`
                    : "Chưa cấu hình"}
              </span>
            </div>

            <form
              className="mt-2 flex max-w-md gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                fd.set("provider", spec.id);
                run(() => saveAiKeyAction(fd), `Đã lưu key ${spec.name}`);
              }}
            >
              <Input
                name="apiKey"
                type="password"
                placeholder={row ? "Nhập key mới để thay thế" : "Dán API key"}
                required
                minLength={8}
                autoComplete="off"
              />
              <Button size="sm" type="submit" disabled={pending}>
                Lưu
              </Button>
            </form>

            {row && (
              <div className="mt-2 flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() => run(() => toggleAiKeyAction(row.id, !row.is_enabled), row.is_enabled ? "Đã tắt BYOK" : "Đã bật BYOK")}
                >
                  {row.is_enabled ? "Tắt" : "Bật"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={pending}
                  onClick={() => run(() => deleteAiKeyAction(row.id), "Đã xóa key")}
                >
                  Xóa key
                </Button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
