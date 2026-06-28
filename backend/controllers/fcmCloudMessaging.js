import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import admin from "firebase-admin";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadServiceAccount() {
  if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    return JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  }

  const credPath =
    process.env.GOOGLE_APPLICATION_CREDENTIALS ||
    path.join(__dirname, "../godachi-service-account-credentials.json");

  if (fs.existsSync(credPath)) {
    return JSON.parse(fs.readFileSync(credPath, "utf8"));
  }

  throw new Error(
    "Firebase credentials not configured. Set GOOGLE_SERVICE_ACCOUNT_JSON or GOOGLE_APPLICATION_CREDENTIALS."
  );
}

const exports = {};

// Initialize the Firebase Admin app once (avoid re-init on hot reload / cron schedulers).
let godachiapp;
if (!admin.apps.length) {
  godachiapp = admin.initializeApp({
    credential: admin.credential.cert(loadServiceAccount()),
  });
} else {
  godachiapp = admin.app();
}

// Stringify nested data so FCM `data` payload is always Map<string,string>.
function flattenData(data) {
  if (!data || typeof data !== "object") return {};
  const out = {};
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined || v === null) continue;
    out[k] = typeof v === "string" ? v : JSON.stringify(v);
  }
  return out;
}

function isUsableToken(token) {
  return (
    typeof token === "string" &&
    token.length > 0 &&
    token !== "null" &&
    token !== "undefined"
  );
}

const sendFcmMessage = async (registrationToken, payload) => {
  if (!isUsableToken(registrationToken)) return false;
  try {
    const message = {
      token: registrationToken,
      notification: payload.notification,
      data: flattenData(payload.data),
      android: { priority: "high" },
      apns: { headers: { "apns-priority": "10" } },
      webpush: {
        headers: { Urgency: "high", TTL: "86400" },
      },
    };
    const response = await godachiapp.messaging().send(message);
    return response;
  } catch (error) {
    console.log("[FCM] send failed:", error?.errorInfo?.code || error?.message || error);
    return false;
  }
};

const sendFcmMessageMulti = async (registrationTokens, payload) => {
  const valid = (Array.isArray(registrationTokens) ? registrationTokens : [])
    .filter(isUsableToken);
  const uniq = [...new Set(valid)];
  if (!uniq.length) return false;
  try {
    const messages = uniq.map((token) => ({
      token,
      notification: payload.notification,
      data: flattenData(payload.data),
      android: { priority: "high" },
      apns: { headers: { "apns-priority": "10" } },
      webpush: {
        headers: { Urgency: "high", TTL: "86400" },
      },
    }));
    const response = await godachiapp.messaging().sendEach(messages);
    if (response?.failureCount) {
      response.responses?.forEach((r, idx) => {
        if (!r.success) {
          console.log(
            "[FCM] one push failed:",
            r.error?.errorInfo?.code || r.error?.message,
            uniq[idx]?.slice(0, 12)
          );
        }
      });
    }
    return response;
  } catch (error) {
    console.log("[FCM] multicast send failed:", error?.errorInfo?.code || error?.message || error);
    return false;
  }
};

exports.sendWelcomeFcmNotification = async (token) => {
  await sendFcmMessage(token, {
    notification: {
      title: "Welcome to Jewellery",
      body: "Welcome and congrats on becoming the part of the Jewellery family. You have successfully registered on our platform.",
    },
    data: { type: "welcome" },
  });
};

exports.sendOrderPlaceFcmNotification = async (token, orderId) => {
  await sendFcmMessage(token, {
    notification: {
      title: "Order Placed Successfully",
      body: `Congratulations, Your orderID #${orderId} is successfully placed. We will ship your order in 48 hours.`,
    },
    data: { type: "order_placed", orderId: String(orderId) },
  });
};

exports.cancelOrderFcmNotification = async (token, orderId) => {
  await sendFcmMessage(token, {
    notification: {
      title: "Order Cancelled Successfully",
      body: `We are sorry but your orderID #${orderId} has been cancelled. We're sorry this order didn't work for you. But we hope we'll see you again.`,
    },
    data: { type: "order_cancelled", orderId: String(orderId) },
  });
};

exports.dispatchOrderFcmNotification = async (token, orderId) => {
  await sendFcmMessage(token, {
    notification: {
      title: "Order Dispatched",
      body: `Your MIVORAA package with orderID #${orderId} has been dispatched successfully. Soon it will be delivered to your doorstep.`,
    },
    data: { type: "order_dispatched", orderId: String(orderId) },
  });
};

exports.deliveredOrderFcmNotification = async (token, orderId) => {
  await sendFcmMessage(token, {
    notification: {
      title: "Order Delivered",
      body: `Your MIVORAA package with orderID #${orderId} has been delivered successfully.`,
    },
    data: { type: "order_delivered", orderId: String(orderId) },
  });
};

exports.returnOrderFcmNotification = async (token, orderId) => {
  await sendFcmMessage(token, {
    notification: {
      title: "Return Request Approved",
      body: `Your return request with returnID #${orderId} has been approved. We will pick up the tags intact originally delivered item within 72 hours.`,
    },
    data: { type: "return_approved", orderId: String(orderId) },
  });
};

exports.refundOrderFcmNotification = async (token, orderId, amount) => {
  await sendFcmMessage(token, {
    notification: {
      title: "Refund Processed",
      body: `Your refund of INR ${amount} for returnID #${orderId} has been processed. It will be credited in your original payment source account within 10 working days.`,
    },
    data: { type: "refund_processed", orderId: String(orderId), amount: String(amount) },
  });
};

exports.sendGenericFcmNotification = async (token, title, body, data = {}) => {
  await sendFcmMessage(token, {
    notification: { title, body },
    data: { title, message: body, ...data },
  });
};

exports.sendGenericFcmNotificationToMany = async (tokens, title, body, data = {}) => {
  await sendFcmMessageMulti(tokens, {
    notification: { title, body },
    data: { title, message: body, ...data },
  });
};

export default exports;
