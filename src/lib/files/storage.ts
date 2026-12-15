import { createAdminClient } from "@/lib/supabase/admin";
import { sanitizeFileName, validateFileMeta } from "./validation";

/**
 * Storage qua Signed URL — SERVER ONLY. File đi thẳng client ↔ Storage,
 * không qua RAM server. Đổi sang R2/S3: thay `SupabaseStorageDriver`.
 */

export function getStorageBucket(): string {
  const bucket = (process.env.STORAGE_BUCKET ?? "").trim();
  if (!bucket) throw new Error("Chưa cấu hình STORAGE_BUCKET");
  return bucket;
}

export type StorageDriver = {
  createSignedUploadUrl(
    path: string
  ): Promise<{ signedUrl: string; token: string }>;
  createSignedDownloadUrl(path: string, expiresInSec: number): Promise<string>;
  remove(paths: string[]): Promise<void>;
};

class SupabaseStorageDriver implements StorageDriver {
  private bucket(): string {
    return getStorageBucket();
  }

  async createSignedUploadUrl(path: string) {
    const { data, error } = await createAdminClient()
      .storage.from(this.bucket())
      .createSignedUploadUrl(path);
    if (error || !data) {
      throw new Error(error?.message ?? "Tạo upload URL thất bại");
    }
    return { signedUrl: data.signedUrl, token: data.token };
  }

  async createSignedDownloadUrl(path: string, expiresInSec: number) {
    const { data, error } = await createAdminClient()
      .storage.from(this.bucket())
      .createSignedUrl(path, expiresInSec);
    if (error || !data) {
      throw new Error(error?.message ?? "Tạo download URL thất bại");
    }
    return data.signedUrl;
  }

  async remove(paths: string[]) {
    const { error } = await createAdminClient()
      .storage.from(this.bucket())
      .remove(paths);
    if (error) throw new Error(error.message);
  }
}

let defaultDriver: StorageDriver | null = null;

export function getStorageDriver(): StorageDriver {
  if (!defaultDriver) defaultDriver = new SupabaseStorageDriver();
  return defaultDriver;
}

/** Test/seeding: thay driver. */
export function setStorageDriver(driver: StorageDriver | null): void {
  defaultDriver = driver;
}

export type UploadTarget = {
  fileId: string;
  uploadUrl: string;
  token: string;
  storagePath: string;
};

/**
 * Validate → sinh path `{userId}/{projectId|account}/{uuid}-{safeName}` →
 * insert `pending` → cấp Signed Upload URL.
 */
export async function createUploadTarget(args: {
  userId: string;
  projectId?: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  allowedMimes?: string[];
  maxBytes?: number;
}): Promise<UploadTarget> {
  validateFileMeta(
    { name: args.fileName, mimeType: args.mimeType, sizeBytes: args.sizeBytes },
    { allowedMimes: args.allowedMimes, maxBytes: args.maxBytes }
  );

  const bucket = getStorageBucket();
  const storagePath = `${args.userId}/${args.projectId ?? "account"}/${crypto.randomUUID()}-${sanitizeFileName(args.fileName)}`;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("stored_files")
    .insert({
      user_id: args.userId,
      project_id: args.projectId ?? null,
      bucket,
      storage_path: storagePath,
      original_name: args.fileName.trim().slice(0, 255),
      mime_type: args.mimeType,
      size_bytes: args.sizeBytes,
      status: "pending",
    })
    .select("id")
    .single();
  if (error || !data) {
    throw new Error(error?.message ?? "Lưu metadata file thất bại");
  }

  const { signedUrl, token } =
    await getStorageDriver().createSignedUploadUrl(storagePath);
  return {
    fileId: data.id as string,
    uploadUrl: signedUrl,
    token,
    storagePath,
  };
}

/** Client báo đã PUT xong → chuyển pending thành ready. */
export async function markFileReady(
  userId: string,
  fileId: string
): Promise<void> {
  const { data, error } = await createAdminClient()
    .from("stored_files")
    .update({ status: "ready" })
    .eq("id", fileId)
    .eq("user_id", userId)
    .eq("status", "pending")
    .select("id");
  if (error) throw new Error(error.message);
  if (((data ?? []) as unknown[]).length === 0) {
    throw new Error("File không tồn tại hoặc không ở trạng thái chờ");
  }
}

/** Signed Download URL 5 phút — chỉ cho file ready của chính user. */
export async function createDownloadUrl(
  userId: string,
  fileId: string,
  expiresInSec = 300
): Promise<{ url: string; expiresIn: number }> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("stored_files")
    .select("storage_path, status")
    .eq("id", fileId)
    .eq("user_id", userId)
    .single();
  if (error || !data) throw new Error("File không tồn tại");
  if ((data.status as string) !== "ready") {
    throw new Error("File chưa sẵn sàng để tải");
  }
  const url = await getStorageDriver().createSignedDownloadUrl(
    data.storage_path as string,
    expiresInSec
  );
  return { url, expiresIn: expiresInSec };
}

/** Xóa object trên Storage rồi đánh dấu deleted (giữ audit). */
export async function deleteStoredFile(
  userId: string,
  fileId: string
): Promise<void> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("stored_files")
    .select("storage_path")
    .eq("id", fileId)
    .eq("user_id", userId)
    .single();
  if (error || !data) throw new Error("File không tồn tại");

  await getStorageDriver().remove([data.storage_path as string]);
  const { error: updateError } = await admin
    .from("stored_files")
    .update({ status: "deleted" })
    .eq("id", fileId)
    .eq("user_id", userId);
  if (updateError) throw new Error(updateError.message);
}
