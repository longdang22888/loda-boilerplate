import crypto from "node:crypto";
import { orderCodeRegex } from "./order-code";

/**
 * Interface tối giản cho cổng thanh toán — thêm PayOS/Stripe sau này
 * chỉ cần 1 class mới + 1 case trong `getBillingGateway()`,
 * không sửa Route Handler.
 */

export type CheckoutRequest = {
  orderCode: string;
  amountVnd: number;
};

export type CheckoutInfo = {
  qrUrl: string;
  accountName: string | null;
};

export type ParsedWebhook =
  | {
      type: "payment";
      orderCode: string;
      gatewayTxId: string;
      amount: number;
      raw: unknown;
    }
  | { type: "ignore"; reason: string };

export interface BillingGateway {
  readonly id: string;
  /** Throw khi thiếu cấu hình hoặc request không qua xác thực. */
  assertAuthorized(request: Request): void;
  createCheckout(order: CheckoutRequest): CheckoutInfo;
  parseWebhookBody(body: unknown): ParsedWebhook;
}

function timingSafeEqualText(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

class SepayGateway implements BillingGateway {
  readonly id = "sepay";

  assertAuthorized(request: Request): void {
    const configured = process.env.SEPAY_API_KEY;
    if (!configured) throw new Error("Chưa cấu hình SEPAY_API_KEY");
    const header = request.headers.get("authorization") ?? "";
    if (!timingSafeEqualText(header, `Apikey ${configured}`)) {
      throw new Error("Sai API key");
    }
  }

  createCheckout(order: CheckoutRequest): CheckoutInfo {
    const bank = process.env.SEPAY_BANK_CODE;
    const acc = process.env.SEPAY_ACCOUNT_NUMBER;
    if (!bank || !acc) {
      throw new Error("Chưa cấu hình SEPAY_BANK_CODE / SEPAY_ACCOUNT_NUMBER");
    }
    const params = new URLSearchParams({
      acc,
      bank,
      amount: String(order.amountVnd),
      des: order.orderCode,
    });
    return {
      qrUrl: `https://qr.sepay.vn/img?${params.toString()}`,
      accountName: process.env.SEPAY_ACCOUNT_NAME ?? null,
    };
  }

  parseWebhookBody(body: unknown): ParsedWebhook {
    const b = body as {
      transferType?: string;
      transferAmount?: number | string;
      content?: string;
      description?: string;
      referenceCode?: string;
      id?: number | string;
    } | null;
    if (!b) return { type: "ignore", reason: "payload rỗng" };
    if (b.transferType !== "in") return { type: "ignore", reason: "không phải tiền vào" };

    const text = `${b.content ?? ""} ${b.description ?? ""}`.toUpperCase();
    const match = text.match(orderCodeRegex());
    if (!match) return { type: "ignore", reason: "không thấy order_code" };

    const gatewayTxId = String(b.referenceCode ?? b.id ?? "");
    if (!gatewayTxId) return { type: "ignore", reason: "thiếu mã giao dịch" };

    const amount = Number(b.transferAmount ?? 0);
    if (!Number.isFinite(amount)) return { type: "ignore", reason: "số tiền không hợp lệ" };

    return {
      type: "payment",
      orderCode: match[0],
      gatewayTxId,
      amount,
      raw: body,
    };
  }
}

/** Chọn cổng theo `BILLING_PROVIDER` — PayOS/Stripe thêm case ở đây. */
export function getBillingGateway(): BillingGateway {
  const provider = (process.env.BILLING_PROVIDER ?? "sepay").toLowerCase();
  switch (provider) {
    case "sepay":
      return new SepayGateway();
    default:
      throw new Error(
        `BILLING_PROVIDER chưa hỗ trợ: ${provider} — thêm adapter trong gateway.ts`
      );
  }
}
