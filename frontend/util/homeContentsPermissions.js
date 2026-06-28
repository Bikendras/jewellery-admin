/** Home Contents / CMS sidebar & pages — matches backend homeslider* roles */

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
  const role = user.role || {};
  return Boolean(
    role.superadmin ||
      role.homesliderview ||
      role["homeslider/list"] ||
      role["homeslider/id"] ||
      role["homeslider/add"] ||
      role.homesliderdelete ||
      role.homeslideronlyyou
  );
}

/** Edit Data — `homeslider/id` */
export function canEditHomeContents(user) {
  if (!user) return false;
  if (isAdminUser(user)) return true;
  const role = user.role || {};
  return Boolean(role.superadmin || role["homeslider/id"]);
}

/** Add Data — `homeslider/add` */
export function canAddHomeContents(user) {
  if (!user) return false;
  if (isAdminUser(user)) return true;
  const role = user.role || {};
  return Boolean(role.superadmin || role["homeslider/add"]);
}

/** Delete Data — `homesliderdelete` */
export function canDeleteHomeContents(user) {
  if (!user) return false;
  if (isAdminUser(user)) return true;
  const role = user.role || {};
  return Boolean(role.superadmin || role.homesliderdelete);
}
