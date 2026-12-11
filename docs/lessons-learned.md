# Kinh nghiệm triển khai Connector Loda

Tài liệu này ghi lại các điểm đã gặp khi đưa Connectors GSC, GA4 và WordPress của Loda vào chạy thật. Dùng như checklist khi thêm provider mới hoặc sửa flow OAuth.

## OAuth Google

- Callback URI phải khớp tuyệt đối với giá trị gửi trong redirect_uri. Mỗi callback là một path riêng. Với một OAuth web client dùng chung, cần đăng ký đầy đủ callback đăng nhập, GSC và GA4 trong Google Cloud Console trước khi test.
- redirect_uri_mismatch và Access blocked thường là lỗi cấu hình client. Đọc error details của Google để lấy URI bị từ chối, rồi kiểm tra client ID runtime thay vì chỉ nhìn file JSON cục bộ.
- GSC và GA4 là hai quyền cấp riêng. Dùng scope tối thiểu của từng connector và đặt include_granted_scopes=false để Google không gộp các grant cũ như Drive hoặc YouTube vào request mới. Helper hiện có trong boilerplate đang dùng một redirect URI và còn bật include_granted_scopes, nên phải đổi trước khi mở flow GA4 hoặc tách callback dispatcher theo provider.
- Authorization state phải ngắn hạn, dùng một lần, ràng buộc với user, session và project/site. State nên lưu dưới dạng hash. PKCE S256 và access_type=offline giúp giảm rủi ro code bị dùng lại và cho phép refresh token ở server.
- Payload của flow chứa verifier và token phải mã hóa. Callback sai state, callback replay, session khác hoặc flow hết hạn đều phải bị từ chối trước khi đọc hoặc ghi connection.
- OAuth consent screen, test user, API tương ứng và quyền property là bốn điều kiện riêng. Callback hợp lệ không chứng minh tài khoản đã đọc được property.

## Mô hình connection

- Tách tài khoản provider ở cấp user khỏi resource ở cấp project. Khi ghi qua service role, luôn kiểm tra cả user sở hữu provider account và project trước khi upsert project connection. Một tài khoản Google có thể cấp nhiều property cho nhiều project. provider_accounts giữ credential, project_connections giữ resource đã chọn.
- Luồng GA4 nên tách thành chọn tài khoản Analytics, tải property/web stream, gợi ý theo hostname và xác nhận property. Chỉ lưu sau khi Data API getMetadata trả thành công.
- Luồng GSC lấy danh sách verified site rồi yêu cầu chọn property. Không suy ra property từ domain hoặc tự lưu mục đầu tiên.
- Reconnect phải giữ connection cũ khi OAuth mới, account mới, property mới hoặc probe mới thất bại. Chỉ thay credential sau khi toàn bộ bước xác minh đã đạt.
- Disconnect chỉ xóa credential và resource local của provider. Không thu hồi quyền Google, không xóa project hoặc nội dung website.

## Credential và API

- Test quyền đọc ở server trước khi ghi database. Không trả encrypted_credentials, access token, refresh token hoặc verifier cho Client Component, URL, log hay thông báo lỗi.
- Dùng AES-256-GCM với key runtime ổn định. Refresh token mới chỉ thay token cũ sau khi xác minh account và OAuth client vẫn khớp.
- Refresh access token trước hạn khoảng 60–120 giây. invalid_grant, thiếu scope hoặc credential hỏng chuyển trạng thái needs_reauth. Lỗi mạng và quota giữ credential cùng trạng thái trước đó để retry an toàn.
- Khi gọi Google API, giới hạn host HTTPS, timeout, redirect, kích thước response và JSON shape. Admin API, Data API, Search Console API và UserInfo là các endpoint cần allowlist riêng.
- Với HTTP client có DNS pinning, Node 24 yêu cầu callback lookup trả mảng khi all=true. Phải validate toàn bộ IP public rồi mới kết nối. Không trả một string trong nhánh all=true.

## UI và trạng thái

- Cho người dùng thấy từng bước cấp quyền, chọn account, chọn property, xác minh và hoàn tất. Nút lưu chỉ xuất hiện sau khi danh sách resource đã tải.
- Phân biệt trạng thái chưa kết nối, đang cấp quyền, chọn account, chọn property, đã kết nối, cần kết nối lại và lỗi mạng/quyền/API.
- Dialog native phù hợp cho credential form. Nút đóng, Escape, focus return và vùng cuộn phải được kiểm ở desktop và mobile.
- Các thời điểm được render ở Server Component và Client Component phải chỉ rõ timezone. Dùng timezone ổn định để tránh hydration mismatch giữa UTC của server và timezone trình duyệt.
- Bảng Connectors nên hiển thị account/resource đã chọn và lần kiểm tra gần nhất nhưng không hiển thị secret.

## Migration và deploy

- Backup PostgreSQL trước migration. Áp migration trong một lệnh riêng, kiểm tra bảng và constraint sau đó, rồi mới recreate app. Không trộn luồng truyền file migration với nhiều lệnh shell có thể làm stdin bị tiêu thụ sai.
- Giữ nguyên .env.production, volume DB và OAuth secret khi thay image. Deploy chỉ service app khi migration không cần khởi động lại DB.
- Kiểm tối thiểu sau deploy gồm image revision, app/db health, /api/health, redirect HTTPS, OAuth authorize URL, callback sai state, UI provider và số connection hiện có.
- Kiểm tra API live bằng account chooser hoặc callback test chưa đủ để kết luận connector đã hoạt động. Cần chọn account/property, probe thật, reload trang và kiểm tra lại status sau refresh token.

## Checklist provider mới

1. Khai báo manifest, scope, endpoint allowlist và resource type.
2. Tạo migration với constraint provider và bảng flow nếu cần.
3. Tạo OAuth state/PKCE flow tách biệt, một lần và có TTL.
4. Liệt kê account/resource, chuẩn hóa dữ liệu, gợi ý nhưng luôn yêu cầu xác nhận.
5. Probe quyền đọc trước khi lưu credential.
6. Mã hóa credential, refresh server-side và map lỗi thành trạng thái nghiệp vụ.
7. Thêm UI loading, empty, error, reauth, reconnect, disconnect và mobile.
8. Viết unit test, DB test, smoke test OAuth và kiểm tra không lộ secret.
9. Backup, migrate, deploy app, smoke-test public rồi ghi bằng chứng release.
