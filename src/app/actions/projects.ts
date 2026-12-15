"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { assertProjectLimit } from "@/lib/billing/entitlements";

export type CreateProjectResult = {
  error: string | null;
  projectId: string | null;
};

export async function createProject(
  formData: FormData
): Promise<CreateProjectResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Tên project không được để trống", projectId: null };

  try {
    await assertProjectLimit(supabase, user.id);
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Vượt hạn mức gói",
      projectId: null,
    };
  }

  const { data, error } = await supabase
    .from("projects")
    .insert({ user_id: user.id, name })
    .select("id")
    .single();

  if (error) return { error: error.message, projectId: null };

  revalidatePath("/projects");
  return { error: null, projectId: data.id as string };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
