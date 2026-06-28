/** Home Contents / CMS (contact, about, web FAQs) — role keys: homeslider* */

export function isAdminUser(user) {
  return (
    user &&
    user.isCustomer === false &&
    user.isStaff === false &&
    user.isManager === false
  );
}

export function canViewHomeContents(user) {
  if (!user) return false;
  if (isAdminUser(user)) return true;
  const roles = user.role || {};
  return Boolean(
    roles.superadmin ||
      roles.homesliderview ||
      roles["homeslider/list"] ||
      roles["homeslider/id"] ||
      roles["homeslider/add"] ||
      roles.homesliderdelete ||
      roles.homeslideronlyyou
  );
}

/** Edit Data — `homeslider/id` */
export function canEditHomeContents(user) {
  if (!user) return false;
  if (isAdminUser(user)) return true;
  const roles = user.role || {};
  return Boolean(roles.superadmin || roles["homeslider/id"]);
}

/** Add Data — `homeslider/add` */
export function canAddHomeContents(user) {
  if (!user) return false;
  if (isAdminUser(user)) return true;
  const roles = user.role || {};
  return Boolean(roles.superadmin || roles["homeslider/add"]);
}

/** Delete Data — `homesliderdelete` */
export function canDeleteHomeContents(user) {
  if (!user) return false;
  if (isAdminUser(user)) return true;
  const roles = user.role || {};
  return Boolean(roles.superadmin || roles.homesliderdelete);
}

export function forbidden403(res) {
  return res.status(403).json({
    message: {
      messagge: "You are not authorized, go away!",
      variant: "error",
    },
  });
}
