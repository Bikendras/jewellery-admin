
export function getStorefrontBaseUrl() {
  const raw =
    process.env.WEB_URL ||
    process.env.EMAIL_PUBLIC_WEB_URL;
  return String(raw).trim().replace(/\/+$/, "");
}
