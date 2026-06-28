/** DB / API image field → string URL (Cloudinary string or { url, secure_url }). */
export function coerceImageUrlString(raw) {
  if (raw == null) return null;
  if (typeof raw === "string") return raw.trim() || null;
  if (typeof raw === "object") {
    if (typeof raw.secure_url === "string" && raw.secure_url.trim()) {
      return raw.secure_url.trim();
    }
    if (typeof raw.url === "string" && raw.url.trim()) return raw.url.trim();
  }
  const s = String(raw).trim();
  return s || null;
}

/** Normalize to absolute http(s) URL when possible. */
export function normalizeAbsoluteImageUrl(u) {
  if (u == null) return null;
  const s = coerceImageUrlString(u);
  if (!s) return null;
  if (s.startsWith("//")) return `https:${s}`;
  if (!/^https?:\/\//i.test(s)) return null;
  return s;
}

/** True when URL is safe to fetch for email inline attachments (not localhost/LAN). */
export function isFetchableEmailImageUrl(url) {
  const normalized = normalizeAbsoluteImageUrl(url);
  if (!normalized) return false;
  try {
    const u = new URL(normalized);
    const h = u.hostname.toLowerCase();
    if (h === "localhost" || h === "127.0.0.1" || h === "0.0.0.0") return false;
    if (h.endsWith(".local")) return false;
    if (/^192\.168\.\d+\.\d+$/.test(h)) return false;
    if (/^10\.\d+\.\d+\.\d+$/.test(h)) return false;
    const m = h.match(/^172\.(\d+)\.\d+\.\d+$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n >= 16 && n <= 31) return false;
    }
    return true;
  } catch {
    return false;
  }
}

/** Relative upload paths → absolute URL for <img src> in emails. */
export function toPublicProductImageUrl(img) {
  const s = coerceImageUrlString(img);
  if (!s) return null;
  const absolute = normalizeAbsoluteImageUrl(s);
  if (absolute) return absolute;
  const bases = [
    process.env.API_PUBLIC_URL,
    process.env.API_URL,
    process.env.EMAIL_PUBLIC_WEB_URL,
    process.env.WEB_URL,
  ].filter((b) => b && String(b).trim());
  for (const base of bases) {
    const b = String(base).replace(/\/$/, "");
    if (!b) continue;
    return `${b}${s.startsWith("/") ? s : `/${s}`}`;
  }
  return null;
}
