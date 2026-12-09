"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  attachResourceAction,
  connectWordPressAction,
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
  | { kind: "wp-form" }
  | { kind: "gsc-accounts"; accountIds: string[] }
  | { kind: "gsc-resources"; accountId: string; loading: boolean; resources: Array<{ id: string; name: string }>; error: string | null };

const CARDS = [
  { id: "gsc", name: "Google Search Console", category: "Google" as const, active: true },
  { id: "wordpress", name: "WordPress", category: "Website & Store" as const, active: true },
  { id: "ga4", name: "Google Analytics 4", category: "Google" as const, active: false },
  { id: "woocommerce", name: "WooCommerce", category: "Website & Store" as const, active: false },
];

export function ConnectorsBoard({
  projectId,
  accounts,
  connections,
}: {
  projectId: string;
  accounts: ConnectorAccount[];
  connections: ConnectorConnection[];
}) {
  const [filter, setFilter] = useState<"all" | "Google" | "Website & Store">("all");
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<Modal>({ kind: "none" });
  const [testResult, setTestResult] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const gscAccounts = accounts.filter((a) => a.provider === "gsc");

  const visibleCards = CARDS.filter(
    (c) =>
      (filter === "all" || c.category === filter) &&
      c.name.toLowerCase().includes(search.toLowerCase())
  );

  function connectionsOf(provider: string) {
    return connections.filter((c) => c.provider === provider);
  }

  function openGscConnect() {
    setFormError(null);
    // Mô hình 2 lớp: nếu đã có tài khoản Google từ trước → chọn luôn, không OAuth lại.
    if (gscAccounts.length > 0) {
      setModal({ kind: "gsc-accounts", accountIds: gscAccounts.map((a) => a.id) });
    } else {
      window.location.href = `/api/connectors/google/connect?projectId=${projectId}&provider=gsc`;
    }
  }

  async function loadResources(accountId: string) {
    setModal({ kind: "gsc-resources", accountId, loading: true, resources: [], error: null });
    try {
      const res = await fetch(`/api/connectors/gsc/resources?accountId=${accountId}`);
      const data = await res.json();
      if (!res.ok) {
        setModal({ kind: "gsc-resources", accountId, loading: false, resources: [], error: data.error ?? "Lỗi tải danh sách site" });
        return;
      }
      setModal({
        kind: "gsc-resources",
        accountId,
        loading: false,
        resources: data.resources ?? [],
        error: null,
      });
    } catch {
      setModal({ kind: "gsc-resources", accountId, loading: false, resources: [], error: "Lỗi mạng" });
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
        {(["all", "Google", "Website & Store"] as const).map((f) => (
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
        {visibleCards.map((card) => {
          const conns = connectionsOf(card.id);
          const account = conns[0]?.provider_accounts;
          const expired = account?.status === "expired";
          const connected = conns.length > 0;
          return (
            <li key={card.id} className="rounded-md border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <div className="font-medium">{card.name}</div>
                <Badge variant={card.active ? (expired ? "destructive" : "accent") : "default"}>
                  {card.active
                    ? expired
                      ? "Cần kết nối lại"
                      : connected
                        ? "Đã kết nối"
                        : "Chưa kết nối"
                    : "Chặng 3"}
                </Badge>
              </div>
              <div className="text-xs text-muted-foreground">{card.category}</div>

              {!card.active ? (
                <p className="mt-3 text-xs text-muted-foreground">
                  Sẽ mở ở Chặng 3 (GA4 dùng lại Google OAuth, Woo dùng form credentials).
                </p>
              ) : (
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
                  {card.id === "gsc" && (
                    <div className="flex items-center gap-2">
                      <Button size="sm" onClick={openGscConnect} disabled={pending}>
                        Kết nối GSC
                      </Button>
                      {gscAccounts.length > 0 && (
                        <Link
                          href={`/api/connectors/google/connect?projectId=${projectId}&provider=gsc`}
                          className="text-xs underline"
                        >
                          + Thêm tài khoản Google khác
                        </Link>
                      )}
                    </div>
                  )}
                  {card.id === "wordpress" && (
                    <Button size="sm" onClick={() => { setFormError(null); setModal({ kind: "wp-form" }); }} disabled={pending}>
                      Kết nối WordPress
                    </Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {/* Modals */}
      {modal.kind === "wp-form" && (
        <form
          className="mt-4 space-y-2 rounded-md border border-border bg-card p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            fd.set("projectId", projectId);
            run(() => connectWordPressAction(fd));
          }}
        >
          <div className="font-medium">Kết nối WordPress</div>
          <p className="text-xs text-muted-foreground">
            Tạo Application Password: WordPress → Users → Profile → Application
            Passwords (30 giây).
          </p>
          <Input name="site_url" placeholder="https://mysite.vn" required />
          <Input name="username" placeholder="username" required />
          <Input name="application_password" placeholder="xxxx xxxx xxxx xxxx" required />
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

      {modal.kind === "gsc-accounts" && (
        <div className="mt-4 rounded-md border border-border bg-card p-4">
          <div className="font-medium">Chọn tài khoản Google</div>
          <div className="mt-2 flex flex-col gap-1">
            {modal.accountIds.map((id) => {
              const a = accounts.find((x) => x.id === id);
              return (
                <button
                  key={id}
                  type="button"
                  className="rounded border border-border px-2 py-1.5 text-left text-sm hover:bg-muted"
                  onClick={() => loadResources(id)}
                >
                  {a?.account_label ?? id}
                </button>
              );
            })}
            <Link
              href={`/api/connectors/google/connect?projectId=${projectId}&provider=gsc`}
              className="text-xs underline"
            >
              + Thêm tài khoản Google khác
            </Link>
          </div>
        </div>
      )}

      {modal.kind === "gsc-resources" && (
        <div className="mt-4 rounded-md border border-border bg-card p-4">
          <div className="font-medium">Chọn site để gắn vào project</div>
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
