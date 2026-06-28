/** Storefront order detail URL (matches Jewellery-User-Frontend orderRoutes.ts). */
export function storefrontOrderDetailUrl(baseURL, orderNumber) {
  const base = String(baseURL || "").replace(/\/$/, "");
  const id = encodeURIComponent(String(orderNumber));
  return `${base}/orders/view?order=${id}`;
}

/** Order detail with tracking section hash (email "Track your order" CTA). */
export function storefrontOrderTrackUrl(baseURL, orderNumber) {
  return `${storefrontOrderDetailUrl(baseURL, orderNumber)}#order-tracking`;
}
