import { logActivity } from "../utils/activityLogger.js";
import {
  buildActivityFromRoute,
  shouldSkipAutoActivityLog,
} from "../utils/activityRouteDescriptor.js";

const SKIP_PATH_PARTS = [
  "/login",
  "/loginuser",
  "/register",
  "/webhook",
  "/payment/",
  "/customerspublic",
  "/productspublic",
  "/settingspublic",
  "/reporting/activityLogs",
  "/cron/",
  "/basket/",
  "/wishlist/",
  "/authenticated",
  "/logout",
  "/staff/updatepassword",
];

function isSuccessfulMutationBody(body) {
  if (!body || typeof body !== "object") return false;
  if (body.variant === "error" || body.master === "error") return false;
  if (body.success === false) return false;
  if (body.variant === "success" || body.variant === "info" || body.variant === "warning")
    return true;
  if (body.master === "success") return true;
  if (body.success === true) return true;
  // Shipment APIs return carrier payload without variant on success
  if (body.status === "success") return true;
  return false;
}

function shouldSkipPath(path) {
  const p = String(path || "").toLowerCase();
  return SKIP_PATH_PARTS.some((part) => p.includes(part));
}

/**
 * Auto-log admin mutations when controllers did not call logActivity explicitly.
 */
export function adminActivityMiddleware(req, res, next) {
  const originalJson = res.json.bind(res);

  res.json = function activityLoggedJson(body) {
    try {
      const method = req.method || "GET";
      const path = req.originalUrl || req.url || "";

      if (
        !req._activityLogged &&
        req.user?._id &&
        method !== "GET" &&
        method !== "HEAD" &&
        !shouldSkipPath(path) &&
        !shouldSkipAutoActivityLog(req) &&
        isSuccessfulMutationBody(body)
      ) {
        const descriptor = buildActivityFromRoute(req, body);
        if (descriptor) {
          void logActivity({
            req,
            action: descriptor.action,
            entityType: descriptor.entityType,
            entityId: descriptor.entityId,
            description: descriptor.description,
            metadata: descriptor.metadata || {},
          });
        }
      }
    } catch (e) {
      console.log("admin activity middleware failed:", e?.message || e);
    }

    return originalJson(body);
  };

  next();
}
