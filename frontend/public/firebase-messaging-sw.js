
importScripts(
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js"
);
importScripts(
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js"
);

firebase.initializeApp({
  apiKey: "AIzaSyCEf7F7tISXqqkDX9Zv7p0idY7rNS2S-UY",
  authDomain: "jewellery-1639f.firebaseapp.com",
  projectId: "jewellery-1639f",
  storageBucket: "jewellery-1639f.firebasestorage.app",
  messagingSenderId: "1018010189185",
  appId: "1:1018010189185:web:4b5492e176d6b5b3487c80",
});

const messaging = firebase.messaging();

function notifyOpenClientsOrderRefresh(payload) {
  const eventType = payload?.data?.type || "";
  if (typeof eventType !== "string" || !eventType.startsWith("order_")) return;
  self.clients
    .matchAll({ type: "window", includeUncontrolled: true })
    .then((clients) => {
      clients.forEach((client) => {
        client.postMessage({
          type: "admin:order-refresh",
          eventType,
          orderId: payload?.data?.orderId || "",
          orderNumber: payload?.data?.orderNumber || "",
        });
      });
    })
    .catch(() => {});
}

messaging.onBackgroundMessage((payload) => {
  const title =
    payload?.notification?.title ||
    payload?.data?.title ||
    "New notification";
  const body =
    payload?.notification?.body ||
    payload?.data?.body ||
    payload?.data?.message ||
    "";
  const tag = payload?.data?.notificationId
    ? `notif-${payload.data.notificationId}`
    : undefined;
  self.registration.showNotification(title, {
    body,
    icon: "/images/logo.png",
    badge: "/images/logo.png",
    tag,
    data: payload?.data || {},
  });
  notifyOpenClientsOrderRefresh(payload);
});

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim())
);

self.addEventListener("notificationclick", (event) => {
  event.notification?.close?.();
  const targetUrl = event?.notification?.data?.url || "/dashboard";
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientsArr) => {
        if (clientsArr && clientsArr.length > 0) {
          const client = clientsArr[0];
          client.focus?.();
          try {
            client.navigate?.(targetUrl);
          } catch {
            /* navigate may fail across origins */
          }
          return;
        }
        return self.clients.openWindow?.(targetUrl);
      })
  );
});
