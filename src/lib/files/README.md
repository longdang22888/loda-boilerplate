# storage-files (optional)

Upload/download qua Signed URL (file không qua RAM server),
CSV UTF-8 BOM + chống formula injection cho Excel tiếng Việt.

- Migration: `supabase/migrations/0011_storage_files.sql`
- Tạo 1 **private bucket** trùng `STORAGE_BUCKET` trong Supabase Storage
- Flag: `appConfig.features.storage`
- Env: `STORAGE_BUCKET=app-files`
- Đổi driver (R2/S3): cài `StorageDriver` mới trong `src/lib/files/storage.ts`
- Không dùng: xóa `src/lib/files/`, `src/app/api/files/`,
  `src/components/files/`
