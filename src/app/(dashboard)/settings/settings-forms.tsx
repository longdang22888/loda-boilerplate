"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updatePasswordAction, updateProfileAction } from "@/app/actions/profile";

function useRun() {
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return { pending, msg, setMsg, startTransition };
}

export function ProfileNameForm({ initialName }: { initialName: string }) {
  const { pending, msg, setMsg, startTransition } = useRun();
  const [name, setName] = useState(initialName);
  return (
    <form
      className="mt-2 flex max-w-md gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData();
        fd.set("full_name", name);
        setMsg(null);
        startTransition(async () => {
          const res = await updateProfileAction(fd);
          setMsg(res.error ? `❌ ${res.error}` : "✅ Đã lưu tên hiển thị");
        });
      }}
    >
      <Input
        name="full_name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Tên hiển thị"
        maxLength={100}
        required
      />
      <Button size="sm" type="submit" disabled={pending}>
        Lưu
      </Button>
      {msg && <span className="self-center text-xs">{msg}</span>}
    </form>
  );
}

export function PasswordForm() {
  const { pending, msg, setMsg, startTransition } = useRun();
  return (
    <form
      className="mt-2 flex max-w-md flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setMsg(null);
        startTransition(async () => {
          const res = await updatePasswordAction(fd);
          setMsg(res.error ? `❌ ${res.error}` : "✅ Đã đổi mật khẩu");
          if (!res.error) e.currentTarget.reset();
        });
      }}
    >
      <Input name="password" type="password" placeholder="Mật khẩu mới (≥ 8 ký tự)" required minLength={8} />
      <Input name="confirmPassword" type="password" placeholder="Nhập lại mật khẩu" required minLength={8} />
      <Button size="sm" type="submit" disabled={pending} className="w-fit">
        Đổi mật khẩu
      </Button>
      {msg && <span className="text-xs">{msg}</span>}
    </form>
  );
}
