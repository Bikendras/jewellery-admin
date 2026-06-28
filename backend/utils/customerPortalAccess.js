import Users from "../models/users.model.js";

/** Shown on login / OTP when `Users.isActive` or portal rules deny access */
export const ACCOUNT_BLOCKED_MESSAGE =
  "Your account has been blocked. Please contact support.";

/**
 * Storefront / OTP users live in Customer; admin panel users live in Users.
 * Blocking updates Users.isActive — this ensures Customer logins respect that too.
 */
export async function isCustomerAllowedPortalAccess(customer) {
  if (!customer) return false;
  if (customer.isActive === false) return false;
  const or = [];
  if (customer.email) or.push({ username: customer.email });
  if (customer.origPhoneInput) or.push({ phone: customer.origPhoneInput });
  if (or.length === 0) return true;
  const portal = await Users.findOne({ $or: or }).select("isActive").lean();
  if (!portal) return true;
  return portal.isActive !== false;
}
