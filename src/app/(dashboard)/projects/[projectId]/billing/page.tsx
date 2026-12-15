import { redirect } from "next/navigation";

/** Billing đã chuyển lên cấp tài khoản — giữ URL cũ redirect về /billing. */
export default function ProjectBillingRedirect() {
  redirect("/billing");
}
