import ActivityLog from "../models/activityLog.model.js";

export function getUserRoleLabel(user) {
  if (!user) return "Unknown";
  if (user.isManager === true) return "Manager";
  if (user.isStaff === true) return "Staff";
  if (user.isCustomer === false) return "Admin";
  return "Customer";
}

export function getUserDisplayName(user) {
  if (!user) return "Unknown";
  const parts = [user.name, user.surname].filter(Boolean);
  if (parts.length) return parts.join(" ").trim();
  return user.username || "Unknown";
}

/** Prevent middleware from writing a second activity row for the same request. */
export function markActivityLogged(req) {
  if (req) req._activityLogged = true;
}

export function getUserEmail(user) {
  if (!user) return null;
  // Admin/staff/manager accounts use `username` as login email in this codebase
  if (typeof user.username === "string" && user.username.trim()) return user.username.trim();
  // Customer login uses `email`
  if (typeof user.email === "string" && user.email.trim()) return user.email.trim();
  return null;
}

const NAME_KEYS = [
  "productName",
  "productCode",
  "title",
  "name",
  "label",
  "couponCode",
  "code",
  "orderNumber",
  "returnNumber",
  "username",
  "businessName",
  "sectionName",
];

/** Pick a display name from one or more objects. */
export function pickEntityName(...sources) {
  for (const source of sources) {
    if (!source || typeof source !== "object") continue;
    for (const key of NAME_KEYS) {
      if (source[key] != null && String(source[key]).trim()) {
        return String(source[key]).trim();
      }
    }
  }
  return null;
}

const VERB_PHRASE = {
  created: "Added",
  updated: "Updated",
  deleted: "Deleted",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
  approved: "Approved",
  shipped: "Shipped",
  delivered: "Marked as delivered",
  received: "Marked return received for",
  refunded: "Processed refund for",
  imported: "Imported",
  activated: "Activated",
  deactivated: "Deactivated",
};

/**
 * Standard CRUD-style activity log with a readable description.
 */
export async function logCrud(
  req,
  verb,
  entityLabel,
  { id = null, name = null, metadata = {} } = {}
) {
  const phrase = VERB_PHRASE[verb] || capitalize(String(verb));
  const label = String(entityLabel || "item").replace(/_/g, " ");
  let namePart = "";
  if (name) namePart = ` "${name}"`;
  else if (id) namePart = ` (ID: ${id})`;

  return logActivity({
    req,
    action: `${String(entityLabel).replace(/\s+/g, "_")}_${verb}`,
    entityType: String(entityLabel).replace(/\s+/g, "_"),
    entityId: id,
    description: `${phrase} ${label}${namePart}`,
    metadata,
  });
}

/** Readable label for staff/manager accounts in activity descriptions. */
export function formatTeamMemberDescription(verb, userOrPayload) {
  const role = getUserRoleLabel(userOrPayload);
  const name = getUserDisplayName(userOrPayload);
  const phrase = VERB_PHRASE[verb] || capitalize(String(verb));
  const id =
    userOrPayload?._id != null
      ? String(userOrPayload._id)
      : userOrPayload?.id != null
        ? String(userOrPayload.id)
        : null;

  const idPart = id ? ` (${id})` : "";
  return `${phrase} ${role} - "${name}" ${idPart}`;
}

function capitalize(s) {
  if (!s) return "";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Record an admin-panel activity. Never throws — failures are logged only.
 */
export async function logActivity({
  req,
  action,
  entityType = null,
  entityId = null,
  description,
  metadata = {},
}) {
  try {
    const user = req?.user;
    if (!user?._id) return;

    markActivityLogged(req);

    await new ActivityLog({
      userId: user._id,
      userName: getUserDisplayName(user),
      userEmail: getUserEmail(user),
      userRole: getUserRoleLabel(user),
      action,
      entityType,
      entityId: entityId != null ? String(entityId) : null,
      description,
      metadata,
    }).save();
  } catch (e) {
    console.log("activity log write failed:", e?.message || e);
  }
}
