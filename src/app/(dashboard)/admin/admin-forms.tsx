"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  adjustCreditsManuallyAction,
  approveOrderManuallyAction,
} from "@/app/actions/admin";

function useRun() {
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return { pending, msg, setMsg, startTransition };
}

/** Form tặng/điều chỉnh credit cho 1 user (admin). */
export function AdjustCreditsForm({ userId }: { userId: string }) {
  const { pending, msg, setMsg, startTransition } = useRun();
  return (
    <form
      className="mt-2 flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        fd.set("userId", userId);
        setMsg(null);
        startTransition(async () => {
          const res = await adjustCreditsManuallyAction(fd);
          setMsg(
            res.error
              ? `❌ ${res.error}`
              : `✅ Số dư mới: ${(res.data?.balanceAfter as number) ?? "?"}`
          );
        });
      }}
    >
      <Input name="amount" type="number" placeholder="+500 / -100" required className="w-32" />
      <Input name="note" placeholder="Lý do (bắt buộc)" required className="w-56" />
      <Button size="sm" type="submit" disabled={pending}>
        Điều chỉnh
      </Button>
      {msg && <span className="text-xs">{msg}</span>}
    </form>
  );
}

/** Nút duyệt tay 1 đơn pending. */
export function ApproveOrderForm({ orderCode }: { orderCode: string }) {
  const { pending, msg, setMsg, startTransition } = useRun();
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        fd.set("orderCode", orderCode);
        setMsg(null);
        startTransition(async () => {
          const res = await approveOrderManuallyAction(fd);
          setMsg(res.error ? `❌ ${res.error}` : "✅ Đã duyệt");
        });
      }}
    >
      <Input name="note" placeholder="Ghi chú đối soát" className="w-40" />
      <Button size="sm" type="submit" disabled={pending}>
        Duyệt tay
      </Button>
      {msg && <span className="text-xs">{msg}</span>}
    </form>
  );
}
