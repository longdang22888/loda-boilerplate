import { appConfig } from "@/config/app";

export const metadata = { title: `Chính sách gia hạn & hoàn tiền — ${appConfig.name}` };

export default function RefundPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Chính sách gia hạn & hoàn tiền</h1>
      <p>
        Thanh toán qua chuyển khoản VietQR là thủ công từng lần —{" "}
        {appConfig.name} <b>không tự động trừ tiền gia hạn</b>. Hệ thống gửi
        mail nhắc trước 3 ngày; bạn chủ động thanh toán đơn mới để nối tiếp gói.
      </p>
      <ul className="list-disc pl-5">
        <li>
          Đơn đã kích hoạt (trạng thái paid): không hoàn tiền, gói và credit
          giữ nguyên đến hết hạn.
        </li>
        <li>
          Chuyển khoản sai nội dung/sai số tiền: đơn không tự khớp — liên hệ{" "}
          {appConfig.supportEmail} kèm ảnh biên lai để được duyệt tay trong 24h
          làm việc.
        </li>
        <li>
          Lỗi kỹ thuật khiến gói không kích hoạt sau khi tiền vào: hoàn tiền
          hoặc cộng bù tương đương trong 7 ngày làm việc.
        </li>
      </ul>
    </>
  );
}
