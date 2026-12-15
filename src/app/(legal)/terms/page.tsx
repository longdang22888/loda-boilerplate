import { appConfig } from "@/config/app";

export const metadata = { title: `Điều khoản sử dụng — ${appConfig.name}` };

export default function TermsPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Điều khoản sử dụng</h1>
      <p>
        {appConfig.name} ({appConfig.legalEntity}) cung cấp nền tảng quản lý
        project và kết nối dịch vụ bên thứ ba. Khi tạo tài khoản, bạn đồng ý:
      </p>
      <ul className="list-disc pl-5">
        <li>Cung cấp thông tin đăng ký chính xác và bảo mật tài khoản.</li>
        <li>
          Chỉ kết nối tài khoản/dịch vụ mà bạn có quyền sử dụng; tuân thủ điều
          khoản của từng nhà cung cấp (Google, WordPress…).
        </li>
        <li>
          Không dùng dịch vụ cho hành vi vi phạm pháp luật, spam hoặc gây quá
          tải hệ thống.
        </li>
        <li>
          Gói trả phí tính theo tài khoản, không hoàn lại khi đã kích hoạt trừ
          trường hợp ghi trong Chính sách hoàn tiền.
        </li>
      </ul>
      <p>
        Chúng tôi có thể tạm ngưng tài khoản vi phạm sau khi thông báo qua
        email. Mọi thắc mắc gửi về {appConfig.supportEmail}.
      </p>
    </>
  );
}
