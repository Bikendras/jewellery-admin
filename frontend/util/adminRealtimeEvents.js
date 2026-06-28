export const ADMIN_ORDER_REFRESH_EVENT = "admin:order-refresh";

const ORDER_REFRESH_PREFIX = "order_";
const RETURN_REFRESH_PREFIX = "return_";

let debounceTimer = null;

/** Order placed, cancelled, return requested, return approved, etc. */
export function isAdminRealtimeRefreshType(type) {
  return (
    typeof type === "string" &&
    (type.startsWith(ORDER_REFRESH_PREFIX) || type.startsWith(RETURN_REFRESH_PREFIX))
  );
}

/** @deprecated use isAdminRealtimeRefreshType */
export function isOrderRelatedFcmType(type) {
  return isAdminRealtimeRefreshType(type);
}

export function dispatchAdminOrderRefresh(detail = {}) {
  if (typeof window === "undefined") return;
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    window.dispatchEvent(
      new CustomEvent(ADMIN_ORDER_REFRESH_EVENT, { detail })
    );
  }, 350);
}

/** Call from foreground FCM handler (Topbar). */
export function handleFcmPayloadForRealtime(payload) {
  const type = payload?.data?.type || "";
  if (!isAdminRealtimeRefreshType(type)) return;
  dispatchAdminOrderRefresh({
    type,
    orderId: payload?.data?.orderId || "",
    orderNumber: payload?.data?.orderNumber || "",
  });
}

/** Call from service worker postMessage (Layout). */
export function handleSwMessageForRealtime(data) {
  if (!data) return;
  const eventType = data.eventType || data.type || "";
  if (
    data.type === "admin:order-refresh" ||
    isAdminRealtimeRefreshType(eventType)
  ) {
    dispatchAdminOrderRefresh({
      type: eventType,
      orderId: data.orderId || "",
      orderNumber: data.orderNumber || "",
    });
  }
}

export function subscribeAdminOrderRefresh(listener) {
  if (typeof window === "undefined") return () => {};
  const handler = (e) => listener(e.detail || {});
  window.addEventListener(ADMIN_ORDER_REFRESH_EVENT, handler);
  return () =>
    window.removeEventListener(ADMIN_ORDER_REFRESH_EVENT, handler);
}
