import Notification from "../models/notification.model.js";
import Users from "../models/users.model.js";
import Customer from "../models/customer.model.js";
import fcmController from "../controllers/fcmCloudMessaging.js";

const { sendGenericFcmNotification, sendGenericFcmNotificationToMany } =
  fcmController;

function resolveUserRoleLabel(userDoc) {
  if (!userDoc) return null;
  if (!userDoc.isCustomer && !userDoc.isStaff && !userDoc.isManager) return "admin";
  if (userDoc.isManager) return "manager";
  if (userDoc.isStaff) return "staff";
  return null;
}

function buildPushPayload({ savedDoc, type, title, body, data }) {
  return {
    type: String(type || ""),
    notificationId: savedDoc?._id ? String(savedDoc._id) : "",
    ...Object.fromEntries(
      Object.entries(data || {}).map(([k, v]) => [
        k,
        typeof v === "string" ? v : v == null ? "" : JSON.stringify(v),
      ])
    ),
  };
}

/**
 * @param {object} opts
 * @param {string|object} opts.customerId       Customer _id (required).
 * @param {string} opts.type                    Event key (e.g. "order_placed").
 * @param {string} opts.title
 * @param {string} opts.body
 * @param {object} [opts.data]                  Extra payload echoed into push.data.
 * @param {string} [opts.channel="system"]
 * @param {boolean} [opts.sendPush=true]        Set false to skip FCM (rare).
 */
export async function createCustomerNotification({
  customerId,
  type,
  title,
  body,
  data = {},
  channel = "system",
  sendPush = true,
}) {
  if (!customerId) return null;

  const saved = await new Notification({
    recipientType: "customer",
    recipientId: customerId,
    type,
    title,
    body,
    data,
    channel,
  }).save();

  if (sendPush) {
    try {
      const cust = await Customer.findById(customerId)
        .select("fcmToken")
        .lean();
      const token = cust?.fcmToken;
      if (token) {
        await sendGenericFcmNotification(
          token,
          title,
          body,
          buildPushPayload({ savedDoc: saved, type, title, body, data })
        );
      }
    } catch (e) {
      console.log(
        "[notif] customer push failed:",
        e?.message || e
      );
    }
  }

  return saved;
}

/**
 *
 * @param {object} opts
 * @param {string|object} opts.userId           Users _id (required).
 * @param {string} opts.type
 * @param {string} opts.title
 * @param {string} opts.body
 * @param {object} [opts.data]
 * @param {string} [opts.channel="system"]
 * @param {boolean} [opts.sendPush=true]
 */
export async function createUserNotification({
  userId,
  type,
  title,
  body,
  data = {},
  channel = "system",
  sendPush = true,
}) {
  if (!userId) return null;

  const u = await Users.findById(userId)
    .select("isCustomer isStaff isManager fcmTokens")
    .lean();
  const role = resolveUserRoleLabel(u);

  const saved = await new Notification({
    recipientType: "user",
    recipientId: userId,
    role,
    type,
    title,
    body,
    data,
    channel,
  }).save();

  if (sendPush) {
    try {
      const tokens = Array.isArray(u?.fcmTokens) ? u.fcmTokens.filter(Boolean) : [];
      if (tokens.length) {
        await sendGenericFcmNotificationToMany(
          tokens,
          title,
          body,
          buildPushPayload({ savedDoc: saved, type, title, body, data })
        );
      }
    } catch (e) {
      console.log(
        "[notif] user push failed:",
        e?.message || e
      );
    }
  }

  return saved;
}
