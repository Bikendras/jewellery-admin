import { initializeApp, getApps } from "firebase/app";
import { getMessaging, getToken, isSupported, onMessage } from "firebase/messaging";

const firebaseConfig = {
  apiKey: "AIzaSyCEf7F7tISXqqkDX9Zv7p0idY7rNS2S-UY",
  authDomain: "jewellery-1639f.firebaseapp.com",
  projectId: "jewellery-1639f",
  storageBucket: "jewellery-1639f.firebasestorage.app",
  messagingSenderId: "1018010189185",
  appId: "1:1018010189185:web:4b5492e176d6b5b3487c80",
};


function getFirebaseApp() {
  if (getApps().length) return getApps()[0];
  return initializeApp(firebaseConfig);
}

async function ensureServiceWorkerReady() {
  if (typeof window === "undefined") return null;
  if (!("serviceWorker" in navigator)) return null;

  // Register the FCM service worker at the root scope
  const reg = await navigator.serviceWorker
    .register("/firebase-messaging-sw.js")
    .catch((e) => {
      console.log("SW register failed:", e);
      return null;
    });
  if (!reg) return null;

  // Wait until SW is active/ready
  try {
    await navigator.serviceWorker.ready;
  } catch {}
  return reg;
}

export async function getAdminFcmToken() {
  if (typeof window === "undefined") return "";
  const supported = await isSupported().catch(() => false);
  if (!supported) return "";

  const vapidKeyRaw="BLdDWzPUVN9md5N-L8Cqetxmmhc-vUBOEReuTQFiswnpZSPqlmj5zXaaCmGqpAKObJVFJPDnaCn2au7zTQLSLBA"

  const vapidKey = String(vapidKeyRaw).trim().replace(/^"|"$/g, "");

  const permission = await Notification.requestPermission().catch(() => "denied");
  if (permission !== "granted") return "";

  const swReg = await ensureServiceWorkerReady();
  if (!swReg) {
    console.log("No active service worker, cannot get FCM token");
    return "";
  }

  const app = getFirebaseApp();
  const messaging = getMessaging(app);

  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: swReg,
  }).catch((error) => {
    console.log('-------error----------',error)
  });
  return token || "";
}

/**
 * Foreground FCM listener (tab open). Background pushes use the service worker.
 * Returns an unsubscribe function.
 */
export async function initAdminForegroundMessaging(onMessageCallback) {
  if (typeof window === "undefined") return () => {};
  const supported = await isSupported().catch(() => false);
  if (!supported) return () => {};
  try {
    const app = getFirebaseApp();
    const messaging = getMessaging(app);
    return onMessage(messaging, onMessageCallback);
  } catch (e) {
    console.log("initAdminForegroundMessaging failed:", e);
    return () => {};
  }
}

