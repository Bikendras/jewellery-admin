import { pickEntityName } from "./activityLogger.js";

/** Normalize request path for activity routing (mounted routes, /api prefix, trailing slash). */
export function normalizeActivityPath(req) {
  const raw = String(req.originalUrl || req.url || "").split("?")[0];
  const mounted = `${req.baseUrl || ""}${req.path || ""}`.split("?")[0];
  let path = raw || mounted;
  if (
    mounted &&
    mounted.includes("/") &&
    (!raw.includes("/") || raw.length < mounted.length)
  ) {
    path = mounted;
  }
  path = path.replace(/^\/api/, "");
  if (path.length > 1 && path.endsWith("/")) {
    path = path.slice(0, -1);
  }
  return path;
}

/** Routes that already log activities explicitly — do not auto-log again. */
const EXPLICIT_ACTIVITY_PATH_PATTERNS = [
  /^\/users(\/|$)/i,
  /^\/staff\/[^/]+$/i,
  /^\/staff\/updatePassword/i,
  /^\/products\/add$/i,
  /^\/products\/[^/]+$/i,
  /^\/products\/changeProduct/i,
  /^\/products\/importCsv/i,
  /^\/settings\/[^/]+$/i,
  /^\/categories(\/|$)/i,
  /^\/coupons(\/|$)/i,
  /^\/orders\//i,
  /^\/customers\/[^/]+$/i,
  /^\/customers\/add$/i,
  /^\/customers\/active\//i,
  /^\/productimages(\/|$)/i,
  /^\/productinventory(\/|$)/i,
  /^\/contactpage(\/|$)/i,
  /^\/aboutpage(\/|$)/i,
  /^\/cms\/faqs(\/|$)/i,
  /^\/cms\/faqcategory(\/|$)/i,
];

export function shouldSkipAutoActivityLog(req) {
  const path = normalizeActivityPath(req);
  return EXPLICIT_ACTIVITY_PATH_PATTERNS.some((re) => re.test(path));
}

const VERB_LABEL = {
  created: "Added",
  updated: "Updated",
  deleted: "Deleted",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
  approved: "Approved",
  shipped: "Created shipment for",
  delivered: "Marked as delivered",
  received: "Marked return received for",
  refunded: "Processed refund for",
};

function capitalize(s) {
  if (!s) return "";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function humanizeCamel(str) {
  return String(str || "")
    .replace(/([A-Z])/g, " $1")
    .replace(/_/g, " ")
    .trim()
    .toLowerCase();
}

function masterEntityFromSegment(segment) {
  return humanizeCamel(
    segment
      .replace(/^add(Edit)?/i, "")
      .replace(/^deleteById/i, "")
      .replace(/^update/i, "")
  );
}

function masterVerbFromSegment(segment, method) {
  if (/^deleteById/i.test(segment)) return "deleted";
  if (/^add/i.test(segment)) return "created";
  if (/^update/i.test(segment)) return "updated";
  if (method === "DELETE") return "deleted";
  return "updated";
}

/**
 * Infer a human-readable activity from the request when no explicit log was written.
 * Returns null if this mutation should not be auto-logged.
 */
export function buildActivityFromRoute(req, body) {
  const path = normalizeActivityPath(req);
  const method = req.method || "GET";
  const name = pickEntityName(req.body, body?.data, body);

  if (shouldSkipAutoActivityLog(req)) {
    return null;
  }

  // POST /products/add with _id is an update (handled explicitly in controller)
  if (/^\/products\/add$/i.test(path) && (req.body?._id || body?._id)) {
    return null;
  }

  // Masters: /masters/addMetals, /masters/updateMetals/:id, etc.
  const masterMatch = path.match(/\/masters\/([A-Za-z0-9]+)/);
  if (masterMatch) {
    const segment = masterMatch[1];
    const entity = masterEntityFromSegment(segment);
    const verb = masterVerbFromSegment(segment, method);
    const phrase = VERB_LABEL[verb] || capitalize(verb);
    const namePart = name ? ` "${name}"` : "";
    return {
      action: `master_${entity.replace(/\s+/g, "_")}_${verb}`,
      entityType: "master",
      entityId: req.params?.id || body?._id || null,
      description: `${phrase} ${entity}${namePart}`,
      metadata: { masterSegment: segment },
    };
  }

  const orderRouteActions = [
    ["createShipmentOrder", "shipped", "order"],
    ["markDelivered", "delivered", "order"],
    ["convertToCodAdmin", "confirmed", "order"],
    ["markPaymentReceivedAdmin", "confirmed", "order"],
    ["updateHsn", "updated", "order"],
    ["cancelReturnAdmin", "cancelled", "return"],
    ["returnProductRecieved", "received", "return"],
    ["processCancelRefund", "refunded", "order"],
    ["processRefund", "refunded", "return"],
    ["add", "created", "order"],
  ];

  if (path.startsWith("/orders/")) {
    for (const [segment, verb, entityType] of orderRouteActions) {
      if (path.includes(`/${segment}`)) {
        const phrase = VERB_LABEL[verb] || capitalize(verb);
        const id = req.params?.id;
        const label = entityType === "return" ? "return" : "order";
        return {
          action: `${entityType}_${verb}`,
          entityType,
          entityId: id,
          description: `${phrase} ${label}${id ? ` (ID: ${id})` : ""}`,
        };
      }
    }
    if (method === "POST" && /\/orders\/[^/]+$/.test(path) && !path.includes("getAll")) {
      return {
        action: "order_updated",
        entityType: "order",
        entityId: req.params?.id,
        description: `Updated order${req.params?.id ? ` (ID: ${req.params.id})` : ""}`,
      };
    }
    if (method === "DELETE" && req.params?.id) {
      return {
        action: "order_deleted",
        entityType: "order",
        entityId: req.params.id,
        description: `Deleted order (ID: ${req.params.id})`,
      };
    }
  }

  const resourceMap = [
    ["/settings/", "settings", "settings"],
    ["/products/", "product", "product"],
    ["/categories/", "category", "category"],
    ["/coupons/", "coupon", "coupon"],
    ["/offers/", "offer", "offer"],
    ["/customers/", "customer", "customer"],
    ["/variants/", "variant", "variant"],
    ["/brands/", "brand", "brand"],
    ["/homeslider/", "home slider", "home_slider"],
    ["/homemenu/", "home menu", "home_menu"],
    ["/topmenu/", "top menu", "top_menu"],
    ["/paymentmethods/", "payment method", "payment_method"],
    ["/orderstatus/", "order status", "order_status"],
    ["/returnStatus/", "return status", "return_status"],
    ["/cms/", "CMS item", "cms"],
    ["/cargoes/", "cargo", "cargo"],
    ["/contactpage/", "contact page", "contact_page"],
    ["/aboutpage/", "about page", "about_page"],
    ["/socialmediacampaign/", "social campaign", "social_campaign"],
    ["/whatsapp-campaign/", "WhatsApp campaign", "whatsapp_campaign"],
    ["/whatsapp/", "WhatsApp template", "whatsapp_template"],
  ];

  for (const [prefix, label, entityType] of resourceMap) {
    if (!path.startsWith(prefix)) continue;
    let verb = "updated";
    if (method === "DELETE" || /delete/i.test(path)) verb = "deleted";
    else if (
      /\/add/i.test(path) ||
      /addEdit/i.test(path) ||
      (method === "POST" && !req.params?.id && !/\/(approve|cancel|mark|create|process|convert|update)/i.test(path))
    ) {
      verb = "created";
    }

    const phrase = VERB_LABEL[verb] || capitalize(verb);
    const namePart = name ? ` "${name}"` : "";
    const id = req.params?.id || body?._id || null;
    return {
      action: `${entityType.replace(/\s+/g, "_")}_${verb}`,
      entityType,
      entityId: id,
      description: `${phrase} ${label}${namePart}${!name && id ? ` (ID: ${id})` : ""}`,
    };
  }

  return null;
}
