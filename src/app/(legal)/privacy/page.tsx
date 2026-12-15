import { appConfig } from "@/config/app";

export const metadata = { title: `Chính sách bảo mật — ${appConfig.name}` };

export default function PrivacyPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Chính sách bảo mật</h1>
      <p>
        {appConfig.legalEntity} thu thập tối thiểu: email đăng nhập, tên hiển
        thị và dữ liệu bạn chủ động kết nối (tài khoản dịch vụ, site, project).
      </p>
      <ul className="list-disc pl-5">
        <li>
          Token/mật khẩu kết nối được mã hóa AES-256-GCM trước khi lưu, chỉ
          giải mã ở phía server khi gọi API đối tác — không bao giờ trả về
          trình duyệt.
        </li>
        <li>
          Bạn có thể gỡ kết nối bất kỳ lúc nào trong trang Connectors; gỡ xong,
          thông tin xác thực của kết nối đó không còn được dùng nữa.
        </li>
        <li>
          Lịch sử thanh toán và email giao dịch được lưu để đối soát, không
          chia sẻ cho bên thứ ba ngoài cổng thanh toán và nhà cung cấp mail.
        </li>
        <li>
          Bạn có quyền yêu cầu xuất hoặc xóa dữ liệu tài khoản qua email{" "}
          {appConfig.supportEmail}.
        </li>
      </ul>
    </>
  );
}
