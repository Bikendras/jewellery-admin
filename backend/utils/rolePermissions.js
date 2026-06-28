/** Shared RBAC helpers for Staff / Manager (role object on Users). */

export function perm(role, key) {
  if (!role || typeof role !== "object") return false;
  return Boolean(role[key]);
}

export function isFullAdminUser(user) {
  if (!user) return false;
  return (
    user.isCustomer === false &&
    user.isStaff === false &&
    user.isManager === false
  );
}

export function isPrivileged(user) {
  return perm(user?.role, "superadmin") || isFullAdminUser(user);
}

/**
 * List/read scope for a module (products, orders, …).
 * @returns {{ allowed: boolean, scope: 'all'|'own'|null }}
 */
export function resolveListAccess(user, module) {
  if (isPrivileged(user)) return { allowed: true, scope: "all" };

  const role = user?.role || {};
  const listKey = `${module}/list`;
  const onlyYouKey = `${module}onlyyou`;
  const viewKey = `${module}view`;
  const editKey = `${module}/id`;
  const addKey = `${module}/add`;
  const deleteKey = `${module}delete`;

  if (perm(role, listKey)) return { allowed: true, scope: "all" };
  if (perm(role, onlyYouKey)) return { allowed: true, scope: "own" };
  if (
    perm(role, viewKey) ||
    perm(role, editKey) ||
    perm(role, addKey) ||
    perm(role, deleteKey)
  ) {
    return { allowed: true, scope: "all" };
  }
  return { allowed: false, scope: null };
}

export function resolveReadOneAccess(user, module) {
  return resolveListAccess(user, module);
}

export function resolveWriteScope(user, module, action) {
  if (isPrivileged(user)) return { allowed: true, scope: "all" };

  const role = user?.role || {};
  const onlyYouKey = `${module}onlyyou`;
  const listKey = `${module}/list`;

  let actionKey;
  if (action === "add") actionKey = `${module}/add`;
  else if (action === "edit") actionKey = `${module}/id`;
  else if (action === "delete") actionKey = `${module}delete`;
  else return { allowed: false, scope: null };

  if (!perm(role, actionKey)) return { allowed: false, scope: null };

  if (perm(role, onlyYouKey) && !perm(role, listKey)) {
    return { allowed: true, scope: "own" };
  }
  return { allowed: true, scope: "all" };
}

export function canAdd(user, module) {
  return resolveWriteScope(user, module, "add").allowed;
}

export function canEdit(user, module) {
  return resolveWriteScope(user, module, "edit");
}

export function canDelete(user, module) {
  return resolveWriteScope(user, module, "delete");
}

export function forbidden403(res) {
  return res.status(403).json({
    message: {
      messagge: "You are not authorized, go away!",
      variant: "error",
    },
  });
}

export function withOwnScope(baseQuery, userId, scope) {
  if (scope === "own") {
    return { ...baseQuery, "created_user.id": `${userId}` };
  }
  return baseQuery;
}
