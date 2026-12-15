import dns from "node:dns/promises";
import net from "node:net";

/** Dải IP private/loopback/link-local — chặn SSRF vào mạng nội bộ VPS. */
function isPrivateIp(ip: string): boolean {
  if (net.isIP(ip) === 0) return false;
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // loopback
    if (a === 169 && b === 254) return true; // link-local (169.254.169.254 metadata)
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 0 || a >= 224) return true; // unspecified/multicast/reserved
    return false;
  }
  // IPv6: loopback, link-local, unique-local, unspecified, multicast
  const low = ip.toLowerCase();
  if (low === "::1" || low === "::") return true;
  if (low.startsWith("fe80:") || low.startsWith("fec0:")) return true;
  if (low.startsWith("fc") || low.startsWith("fd")) return true;
  if (low.startsWith("ff")) return true;
  return false;
}

function isBlockedHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/\.+$/, "");
  if (h === "localhost") return true;
  if (h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".localhost"))
    return true;
  // Dạng số của 127.0.0.1 (2130706433, 0x7f000001) — chặn bypass bằng số nguyên/hex
  if (/^(2130706433|0x7f000001|017700000001)$/.test(h)) return true;
  return false;
}

/**
 * Chặn SSRF: chỉ cho URL công khai.
 * - Bắt buộc https ở production (cho phép http khi dev/localhost để test local).
 * - Chặn hostname nội bộ + IP literal private.
 * - Resolve DNS rồi chặn IP private (chống DNS-rebinding cơ bản).
 * Throw khi URL không an toàn.
 */
export async function assertPublicSiteUrl(raw: string): Promise<string> {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error("site_url không phải URL hợp lệ");
  }
  const isProd = process.env.NODE_ENV === "production";
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("site_url phải là http(s)");
  }
  if (isProd && url.protocol !== "https:") {
    throw new Error("Production yêu cầu site_url https");
  }
  if (!url.hostname) throw new Error("site_url thiếu hostname");
  if (isBlockedHostname(url.hostname)) {
    throw new Error("site_url nội bộ không được phép");
  }
  if (net.isIP(url.hostname) !== 0) {
    if (isPrivateIp(url.hostname)) {
      throw new Error("site_url nội bộ không được phép");
    }
    return url.toString().replace(/\/+$/, "");
  }
  // Hostname public → resolve DNS, chặn nếu trỏ vào IP private
  try {
    const addrs = await dns.lookup(url.hostname, { all: true });
    if (addrs.some((a) => isPrivateIp(a.address))) {
      throw new Error("site_url nội bộ không được phép");
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes("nội bộ")) throw err;
    throw new Error("Không resolve được site_url — kiểm tra domain");
  }
  return url.toString().replace(/\/+$/, "");
}

/**
 * Fetch chỉ qua host công khai, kể cả khi server redirect (301/302/307/308).
 * Dùng `redirect: "manual"` rồi validate từng Location trước khi theo —
 * chặn domain public redirect ngược về 127.0.0.1. Tối đa 3 hop.
 */
export async function fetchPublicUrl(
  raw: string,
  init?: RequestInit,
  maxRedirects = 3
): Promise<Response> {
  let current = await assertPublicSiteUrl(raw);
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const res = await fetch(current, { ...init, redirect: "manual" });
    if (![301, 302, 303, 307, 308].includes(res.status)) return res;
    const location = res.headers.get("location");
    await res.arrayBuffer().catch(() => undefined);
    if (!location) throw new Error("Redirect thiếu Location — dừng để an toàn");
    if (hop === maxRedirects) throw new Error("Quá nhiều redirect — dừng để an toàn");
    current = await assertPublicSiteUrl(new URL(location, current).toString());
  }
  throw new Error("Quá nhiều redirect — dừng để an toàn");
}
