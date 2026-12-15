# connectors (optional)

Động cơ kết nối bên thứ ba: OAuth2 / API Key mã hóa AES-256-GCM,
mô hình `provider_accounts` → `project_connections`.

- Bật/tắt: `appConfig.features.connectors` trong `src/config/app.ts`
- Env: `ENCRYPTION_KEY`, `OAUTH_STATE_SECRET`
  (+ `GOOGLE_CONNECTOR_*` nếu dùng Google OAuth2)
- DB: `provider_accounts`, `project_connections`
  (RLS theo user, CHECK đã nới ở `0005`)
- Thêm connector: tạo `src/connectors/<id>/{manifest,client,adapter}.ts`
  theo `ConnectorAdapter` (xem mẫu OAuth2 và Credentials trong
  `examples/connectors/`), đăng ký 1 dòng vào `registry.ts`
- Không dùng: đặt `features.connectors = false` và xóa
  `src/connectors/`, `src/app/actions/connectors.ts`,
  `src/app/api/connectors/`,
  `src/app/(dashboard)/projects/[projectId]/connectors/`,
  `src/components/projects/connectors-board.tsx`
  (+ `src/lib/google-oauth.ts` nếu không dùng Google OAuth2)
