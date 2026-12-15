/**
 * Analytics env-gated — 0 package mới. Đặt NEXT_PUBLIC_PLAUSIBLE_DOMAIN
 * (VD: app.yourdomain.com) để gắn Plausible; để trống thì render null.
 * Dùng PostHog/Umami: thay thẻ script tương ứng ở đây.
 */
export function AnalyticsScript() {
  const domain = (process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN ?? "").trim();
  if (!domain) return null;
  return (
    <script
      defer
      data-domain={domain}
      src="https://plausible.io/js/script.js"
    />
  );
}
