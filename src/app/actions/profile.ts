"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type ProfileActionResult = {
  error: string | null;
  ok: boolean;
};

/** Đổi tên hiển thị — RLS + trigger 0003 cho update full_name an toàn. */
export async function updateProfileAction(
  formData: FormData
): Promise<ProfileActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const parsed = z
    .string()
    .trim()
    .min(1, "Tên không được để trống")
    .max(100, "Tên tối đa 100 ký tự")
    .safeParse(String(formData.get("full_name") ?? ""));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Tên không hợp lệ", ok: false };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data })
    .eq("id", user.id);
  if (error) return { error: error.message, ok: false };

  revalidatePath("/settings");
  revalidatePath("/projects");
  return { error: null, ok: true };
}

/** Đặt/đổi mật khẩu — dùng cho cả link reset lẫn user Google muốn thêm password. */
export async function updatePasswordAction(
  formData: FormData
): Promise<ProfileActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");
  if (password.length < 8) {
    return { error: "Mật khẩu tối thiểu 8 ký tự", ok: false };
  }
  if (password !== confirm) {
    return { error: "Mật khẩu nhập lại không khớp", ok: false };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message, ok: false };
  return { error: null, ok: true };
}
