"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";

type Mode = "login" | "signup" | "reset";

const TITLES: Record<Mode, { submit: string; hint: string }> = {
  login: { submit: "Đăng nhập", hint: "Chưa có tài khoản? Đăng ký" },
  signup: { submit: "Đăng ký", hint: "Đã có tài khoản? Đăng nhập" },
  reset: { submit: "Gửi link đặt lại", hint: "Quay lại đăng nhập" },
};

/** Form email/password 3 chế độ — dùng chung Supabase Auth + /auth/callback. */
export function EmailAuthForm({ next }: { next?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function switchMode(next: Mode) {
    setMode(next);
    setMsg(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const mail = email.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) {
      setMsg("Email chưa hợp lệ");
      return;
    }
    if (mode !== "reset" && password.length < 8) {
      setMsg("Mật khẩu tối thiểu 8 ký tự");
      return;
    }
    startTransition(async () => {
      const supabase = createClient();
      const origin = window.location.origin;
      try {
        const afterAuth = next && next !== "" ? next : "/projects";
        if (mode === "login") {
          const { error } = await supabase.auth.signInWithPassword({
            email: mail,
            password,
          });
          if (error) throw error;
          router.push(afterAuth);
          router.refresh();
        } else if (mode === "signup") {
          const { data, error } = await supabase.auth.signUp({
            email: mail,
            password,
            options: {
              emailRedirectTo:
                next && next !== ""
                  ? `${origin}/auth/callback?next=${encodeURIComponent(next)}`
                  : `${origin}/auth/callback`,
            },
          });
          if (error) throw error;
          setMsg(
            data.session
              ? "Đăng ký thành công — đang chuyển…"
              : "Kiểm tra hộp thư để xác minh email rồi đăng nhập."
          );
          if (data.session) {
            router.push(afterAuth);
            router.refresh();
          }
        } else {
          const { error } = await supabase.auth.resetPasswordForEmail(mail, {
            redirectTo: `${origin}/auth/callback?next=/settings`,
          });
          if (error) throw error;
          setMsg("Đã gửi link đặt lại mật khẩu — kiểm tra hộp thư.");
        }
      } catch (err) {
        setMsg(err instanceof Error ? err.message : "Thất bại, thử lại sau");
      }
    });
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-2 text-left">
      <Input
        type="email"
        placeholder="Email công việc"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
      />
      {mode !== "reset" && (
        <Input
          type="password"
          placeholder={mode === "signup" ? "Mật khẩu (≥ 8 ký tự)" : "Mật khẩu"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
        />
      )}
      {msg && <p className="text-xs text-muted-foreground">{msg}</p>}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Đang xử lý…" : TITLES[mode].submit}
      </Button>
      <div className="flex justify-between text-xs">
        <button
          type="button"
          className="underline"
          onClick={() => switchMode(mode === "signup" ? "login" : "signup")}
        >
          {TITLES[mode].hint}
        </button>
        {mode !== "reset" && (
          <button
            type="button"
            className="underline"
            onClick={() => switchMode("reset")}
          >
            Quên mật khẩu?
          </button>
        )}
      </div>
    </form>
  );
}
