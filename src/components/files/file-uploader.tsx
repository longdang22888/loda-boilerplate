"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";

export type UploadedFile = {
  fileId: string;
  fileName: string;
};

/**
 * Upload 3 bước dùng chung: xin Signed URL → PUT trực tiếp → PATCH xác nhận.
 * File không qua RAM server.
 */
export function FileUploader({
  projectId,
  accept,
  maxSizeMb,
  onUploaded,
}: {
  projectId?: string;
  accept?: string;
  maxSizeMb?: number;
  onUploaded: (file: UploadedFile) => void;
}) {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onPick(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setStatus(null);
    if (maxSizeMb && file.size > maxSizeMb * 1024 * 1024) {
      setStatus(`❌ File vượt quá ${maxSizeMb} MB`);
      return;
    }
    setBusy(true);
    try {
      // 1. Xin Signed Upload URL.
      setStatus("Đang tạo upload URL…");
      const init = await fetch("/api/files/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || "application/octet-stream",
          sizeBytes: file.size,
          projectId: projectId ?? null,
        }),
      });
      const initJson = (await init.json()) as {
        fileId?: string;
        uploadUrl?: string;
        token?: string;
        error?: string;
      };
      if (!init.ok || !initJson.fileId || !initJson.uploadUrl) {
        throw new Error(initJson.error ?? "Tạo upload URL thất bại");
      }

      // 2. PUT trực tiếp lên Storage.
      setStatus("Đang tải lên…");
      const put = await fetch(initJson.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!put.ok) throw new Error(`Upload thất bại (HTTP ${put.status})`);

      // 3. Xác nhận hoàn tất.
      setStatus("Đang xác nhận…");
      const done = await fetch(`/api/files/${initJson.fileId}`, {
        method: "PATCH",
      });
      const doneJson = (await done.json()) as { error?: string };
      if (!done.ok) throw new Error(doneJson.error ?? "Xác nhận thất bại");

      setStatus("✅ Tải lên thành công");
      onUploaded({ fileId: initJson.fileId, fileName: file.name });
    } catch (err) {
      setStatus(`❌ ${err instanceof Error ? err.message : "Tải lên thất bại"}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="text-sm">
      <Input
        type="file"
        accept={accept}
        disabled={busy}
        onChange={(e) => onPick(e.target.files)}
      />
      {status && <p className="mt-1 text-xs text-muted-foreground">{status}</p>}
    </div>
  );
}
