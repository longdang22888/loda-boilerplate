"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type { PublicConnectorManifest } from "@/connectors/types";
import {
  attachResourceAction,
  connectCredentialsAction,
  disconnectConnectionAction,
  toggleConnectionAction,
} from "@/app/actions/connectors";

export type ConnectorAccount = {
  id: string;
  user_id: string;
  provider: string;
  account_label: string;
  status: string;
  last_error: string | null;
};

export type ConnectorConnection = {
  id: string;
  provider: string;
  resource_id: string;
  resource_name: string;
  is_enabled: boolean;
  provider_account_id: string;
  provider_accounts: { account_label: string; status: string } | null;
};

type Modal =
  | { kind: "none" }
  | { kind: "credentials"; manifest: PublicConnectorManifest }
  | {
      kind: "oauth-accounts";
      manifest: PublicConnectorManifest;
      accountIds: string[];
    }
  | {
      kind: "oauth-resources";
      manifest: PublicConnectorManifest;
      accountId: string;
      loading: boolean;
      resources: Array<{ id: string; name: string }>;
      error: string | null;
    };

/**
 * Board render hoàn toàn từ `manifests` (registry) — thêm provider mới
 * không sửa file này. Hai luồng modal tổng quát theo `authType`:
 * credentials → form động; oauth2 → chọn account cũ hoặc OAuth mới.
 */
export function ConnectorsBoard({
  projectId,
  manifests,
  accounts,
  connections,
}: {
  projectId: string;
  manifests: PublicConnectorManifest[];
  accounts: ConnectorAccount[];
  connections: ConnectorConnection[];
}) {
  const categories = Array.from(new Set(manifests.map((m) => m.category)));
  const [filter, setFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<Modal>({ kind: "none" });
  const [testResult, setTestResult] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const visible = manifests.filter(
    (m) =>
      (filter === "all" || m.category === filter) &&
      `${m.name} ${m.description}`.toLowerCase().includes(search.toLowerCase())
  );

  function connectionsOf(provider: string) {
    return connections.filter((c) => c.provider === provider);
  }

  function openConnect(manifest: PublicConnectorManifest) {
    setFormError(null);
    if (manifest.authType === "credentials") {
      setModal({ kind: "credentials", manifest });
      return;
    }
    // oauth2: có account cũ thì chọn luôn, chưa có thì OAuth mới.
    const ids = accounts.filter((a) => a.provider === manifest.id).map((a) => a.id);
    if (ids.length > 0) {
      setModal({ kind: "oauth-accounts", manifest, accountIds: ids });
    } else if (manifest.oauthConnectUrl) {
      // API route trả redirect 302 sang Google — cần full navigation.
      window.location.assign(
        `${manifest.oauthConnectUrl}?projectId=${projectId}&provider=${manifest.id}`
      );
    } else {
      setFormError("Connector chưa cấu hình OAuth");
    }
  }

  async function loadResources(manifest: PublicConnectorManifest, accountId: string) {
    setModal({ kind: "oauth-resources", manifest, accountId, loading: true, resources: [], error: null });
    try {
      const res = await fetch(
        `/api/connectors/${manifest.id}/resources?accountId=${accountId}`
      );
      const data = await res.json();
      if (!res.ok) {
        setModal({ kind: "oauth-resources", manifest, accountId, loading: false, resources: [], error: data.error ?? "Lỗi tải danh sách" });
        return;
      }
      setModal({
        kind: "oauth-resources",
        manifest,
        accountId,
        loading: false,
        resources: data.resources ?? [],
        error: null,
      });
    } catch {
      setModal({ kind: "oauth-resources", manifest, accountId, loading: false, resources: [], error: "Lỗi mạng" });
    }
  }

  async function test(connectionId: string) {
    setTestResult("Đang chạy thử…");
    try {
      const res = await fetch("/api/connectors/test-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, connectionId }),
      });
      const data = await res.json();
      setTestResult(data.ok ? `✅ ${data.summary}` : `❌ ${data.error}`);
    } catch {
      setTestResult("❌ Lỗi mạng khi chạy test");
    }
  }

  if (manifests.length === 0) {
    return (
      <div className="mt-4 rounded-md border border-border bg-card p-6 text-center text-sm text-muted-foreground">
        Chưa có connector nào được đăng ký trong{" "}
        <span className="font-mono">src/connectors/registry.ts</span>.
      </div>
    );
  }

  function run(fn: () => Promise<unknown>) {
    startTransition(async () => {
      const res = (await fn()) as { error: string | null };
      if (res?.error) setFormError(res.error);
      else {
        setFormError(null);
        setModal({ kind: "none" });
      }
    });
  }

  return (
    <div>
      {/* Thanh lọc + tìm kiếm */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {(["all", ...categories] as const).map((f) => (
          <Button
            key={f}
            size="sm"
            variant={filter === f ? "default" : "outline"}
            onClick={() => setFilter(f)}
          >
            {f === "all" ? "Tất cả" : f}
          </Button>
        ))}
        <Input
          className="max-w-xs"
          placeholder="Tìm connector…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {testResult && (
        <p className="mt-3 rounded border border-border bg-muted p-2 text-xs">{testResult}</p>
      )}
      {formError && <p className="mt-3 text-xs text-destructive">{formError}</p>}

      {/* Card grid */}
      <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {visible.map((manifest) => {
          const conns = connectionsOf(manifest.id);
          const account = conns[0]?.provider_accounts;
          const expired = account?.status === "expired";
          const connected = conns.length > 0;
          const providerAccounts = accounts.filter((a) => a.provider === manifest.id);
          return (
            <li key={manifest.id} className="rounded-md border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <div className="font-medium">{manifest.name}</div>
                <Badge variant={expired ? "destructive" : connected ? "accent" : "default"}>
                  {expired
                    ? "Cần kết nối lại"
                    : connected
                      ? "Đã kết nối"
                      : "Chưa kết nối"}
                </Badge>
              </div>
              <div className="text-xs text-muted-foreground">{manifest.description}</div>
              <div className="text-xs text-muted-foreground">{manifest.category}</div>

              <div className="mt-3">
                {connected && (
                  <ul className="mb-2 flex flex-col gap-1">
                    {conns.map((c) => (
                      <li key={c.id} className="rounded border border-border p-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate">{c.resource_name}</span>
                          <span className="flex items-center gap-1">
                            <button
                              type="button"
                              title={c.is_enabled ? "Đang bật" : "Đang tắt"}
                              onClick={() => run(() => toggleConnectionAction(c.id, projectId, !c.is_enabled))}
                              className={`h-4 w-8 rounded-full ${c.is_enabled ? "bg-green-600" : "bg-muted-foreground/40"}`}
                            >
                              <span className={`block h-3 w-3 translate-x-0.5 rounded-full bg-white transition ${c.is_enabled ? "translate-x-4" : ""}`} />
                            </button>
                            <Button size="sm" variant="ghost" disabled={pending || !c.is_enabled} onClick={() => test(c.id)}>
                              Test
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={pending}
                              onClick={() => run(() => disconnectConnectionAction(c.id, projectId))}
                            >
                              Gỡ
                            </Button>
                          </span>
                        </div>
                        <div className="text-muted-foreground">tài khoản: {c.provider_accounts?.account_label ?? "?"}</div>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex items-center gap-2">
                  <Button size="sm" onClick={() => openConnect(manifest)} disabled={pending}>
                    Kết nối {manifest.name}
                  </Button>
                  {manifest.authType === "oauth2" &&
                    providerAccounts.length > 0 &&
                    manifest.oauthConnectUrl && (
                      <Link
                        href={`${manifest.oauthConnectUrl}?projectId=${projectId}&provider=${manifest.id}`}
                        className="text-xs underline"
                      >
                        + Thêm tài khoản khác
                      </Link>
                    )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {/* Modal: form credentials động */}
      {modal.kind === "credentials" && (
        <form
          className="mt-4 space-y-2 rounded-md border border-border bg-card p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            fd.set("provider", modal.manifest.id);
            fd.set("projectId", projectId);
            run(() => connectCredentialsAction(fd));
          }}
        >
          <div className="font-medium">Kết nối {modal.manifest.name}</div>
          <p className="text-xs text-muted-foreground">{modal.manifest.description}</p>
          {(modal.manifest.credentialFields ?? []).map((f) => (
            <Input
              key={f.name}
              name={f.name}
              type={f.type === "password" ? "password" : f.type === "url" ? "url" : "text"}
              placeholder={f.placeholder ?? f.label}
              required={f.required ?? true}
            />
          ))}
          <div className="flex gap-2">
            <Button size="sm" type="submit" disabled={pending}>
              {pending ? "Đang kiểm tra & lưu…" : "Kiểm tra & Lưu"}
            </Button>
            <Button size="sm" variant="ghost" type="button" onClick={() => setModal({ kind: "none" })}>
              Hủy
            </Button>
          </div>
        </form>
      )}

      {/* Modal: chọn account OAuth có sẵn */}
      {modal.kind === "oauth-accounts" && (
        <div className="mt-4 rounded-md border border-border bg-card p-4">
          <div className="font-medium">Chọn tài khoản {modal.manifest.name}</div>
          <div className="mt-2 flex flex-col gap-1">
            {modal.accountIds.map((id) => {
              const a = accounts.find((x) => x.id === id);
              return (
                <button
                  key={id}
                  type="button"
                  className="rounded border border-border px-2 py-1.5 text-left text-sm hover:bg-muted"
                  onClick={() => loadResources(modal.manifest, id)}
                >
                  {a?.account_label ?? id}
                </button>
              );
            })}
            {modal.manifest.oauthConnectUrl && (
              <Link
                href={`${modal.manifest.oauthConnectUrl}?projectId=${projectId}&provider=${modal.manifest.id}`}
                className="text-xs underline"
              >
                + Thêm tài khoản khác
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Modal: chọn resource để gắn vào project */}
      {modal.kind === "oauth-resources" && (
        <div className="mt-4 rounded-md border border-border bg-card p-4">
          <div className="font-medium">Chọn resource để gắn vào project</div>
          {modal.loading && <p className="mt-2 text-xs text-muted-foreground">Đang tải…</p>}
          {modal.error && <p className="mt-2 text-xs text-destructive">{modal.error}</p>}
          <ul className="mt-2 flex flex-col gap-1">
            {modal.resources.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  className="w-full rounded border border-border px-2 py-1.5 text-left text-sm hover:bg-muted"
                  onClick={() =>
                    run(() => {
                      const fd = new FormData();
                      fd.set("projectId", projectId);
                      fd.set("accountId", modal.accountId);
                      fd.set("resourceId", r.id);
                      return attachResourceAction(fd);
                    })
                  }
                >
                  {r.name}
                </button>
              </li>
            ))}
          </ul>
          <Button size="sm" variant="ghost" className="mt-2" onClick={() => setModal({ kind: "none" })}>
            Đóng
          </Button>
        </div>
      )}
    </div>
  );
}
