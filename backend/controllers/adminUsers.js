import Users from "../models/users.model.js";
import {
  logActivity,
  formatTeamMemberDescription,
  getUserRoleLabel,
} from "../utils/activityLogger.js";

const exports = {};
const title = "User";

function isAdminUser(req) {
  const u = req?.user;
  if (!u) return false;
  return (
    u.isCustomer === false && u.isStaff === false && u.isManager === false
  );
}

function canListUsers(rolesControl, req) {
  return Boolean(
    isAdminUser(req) ||
      rolesControl?.superadmin ||
      rolesControl?.staffview ||
      rolesControl?.["staff/list"] ||
      rolesControl?.["staff/id"] ||
      rolesControl?.["staff/add"] ||
      rolesControl?.staffdelete,
  );
}

function shouldExcludeSelfFromUserList(req) {
  return !isAdminUser(req) && !req?.user?.role?.superadmin;
}

const userProjection = {
  isActive: 1,
  name: 1,
  surname: 1,
  username: 1,
  _id: 1,
  isCustomer: 1,
  isStaff: 1,
  isManager: 1,
  phone: 1,
  prefix: 1,
  updatedAt: 1,
  createdAt: 1,
};

// get all staff + managers from users collection
exports.getAll = async (req, res) => {
  const rolesControl = req.user.role;
  const baseFilter = {
    isCustomer: false,
    $or: [{ isStaff: true }, { isManager: true }],
  };
  try {
    if (canListUsers(rolesControl, req)) {
      const filter = { ...baseFilter };
      if (shouldExcludeSelfFromUserList(req)) {
        filter._id = { $ne: req.user._id };
      }
      const users = await Users.find(filter, userProjection)
        .sort({ updatedAt: -1 })
        .lean()
        .exec();
      return res.json(users);
    }
    if (rolesControl["staffonlyyou"] || rolesControl["customeronlyyou"]) {
      const users = await Users.find(
        { "created_user.id": `${req.user._id}`, ...baseFilter },
        userProjection
      )
        .sort({ updatedAt: -1 })
        .lean()
        .exec();
      return res.json(users);
    }
    return res.status(403).json({
      message: { messagge: "You are not authorized, go away!", variant: "error" },
    });
  } catch (err) {
    return res.json({ messagge: "Error: " + err, variant: "error" });
  }
};

// count staff + managers
exports.counts = async (req, res) => {
  try {
    const n = await Users.countDocuments({
      isCustomer: false,
      $or: [{ isStaff: true }, { isManager: true }],
    });
    return res.json(n);
  } catch (err) {
    return res
      .status(400)
      .json({ messagge: "Error: " + err, variant: "error" });
  }
};

// create a new staff or manager in users collection
exports.add = (req, res) => {
  const rolesControl = req.user.role;
  if (rolesControl["staff/add"] || isAdminUser(req) || rolesControl.superadmin) {
    if (req.body.isCustomer === true || req.body.isCustomer === "true") {
      return res.status(403).json({
        messagge:
          "Customer accounts are created from the storefront only, not from the admin panel.",
        variant: "error",
      });
    }
    const phone =
      typeof req.body.phone === "string" ? req.body.phone.trim() : "";
    const prefix =
      typeof req.body.prefix === "string" ? req.body.prefix.trim() : "";
    if (!/^\d{10}$/.test(phone)) {
      return res.json({ messagge: "Phone must be 10 digits", variant: "error" });
    }
    if (!/^\d{1,4}$/.test(prefix)) {
      return res.json({ messagge: "Invalid phone prefix", variant: "error" });
    }
    const isMgr =
      req.body.isManager === true ||
      req.body.isManager === "true" ||
      req.body.role === "manager";
    const isStf =
      req.body.isStaff === true ||
      req.body.isStaff === "true" ||
      req.body.role === "staff";
    if (!isMgr && !isStf) {
      return res.json({
        messagge: "Choose Staff or Manager role.",
        variant: "error",
      });
    }
    const payload = {
      ...req.body,
      isCustomer: false,
      isManager: !!isMgr,
      isStaff: !isMgr,
    };
    new Users(payload)
      .save()
      .then(async (data) => {
        await logActivity({
          req,
          action: "member_added",
          entityType: "user",
          entityId: data._id,
          description: formatTeamMemberDescription("created", data),
          metadata: {
            username: data.username,
            role: getUserRoleLabel(data),
          },
        });
        return res.json({ messagge: title + " Added", variant: "success", data });
      })
      .catch((err) =>
        res.json({ messagge: "Error: " + err, variant: "error" })
      );
  } else {
    res.status(403).json({
      message: { messagge: "You are not authorized, go away!", variant: "error" },
    });
  }
};

// get a single staff / manager by id
exports.getById = (req, res) => {
  const rolesControl = req.user.role;
  if (
    canListUsers(rolesControl, req) ||
    String(req.user._id) === String(req.params.id)
  ) {
    Users.findOne({ _id: req.params.id, isCustomer: false })
      .then((data) => res.json(data))
      .catch((err) =>
        res.status(400).json({ messagge: "Error: " + err, variant: "error" })
      );
  } else if (rolesControl["staffonlyyou"]) {
    Users.findOne({
      _id: req.params.id,
      isCustomer: false,
      "created_user.id": `${req.user._id}`,
    })
      .then((data) => {
        if (data) return res.json(data);
        res.status(403).json({
          message: { messagge: "You are not authorized, go away!", variant: "error" },
        });
      })
      .catch((err) =>
        res.status(400).json({ messagge: "Error: " + err, variant: "error" })
      );
  } else {
    res.status(403).json({
      message: { messagge: "You are not authorized, go away!", variant: "error" },
    });
  }
};

// update a staff / manager record
exports.update = (req, res) => {
  const rolesControl = req.user.role;
  if (
    rolesControl["staff/id"] ||
    isAdminUser(req) ||
    rolesControl.superadmin ||
    String(req.user._id) === String(req.params.id)
  ) {
    const phone =
      typeof req.body.phone === "string" ? req.body.phone.trim() : "";
    const prefix =
      typeof req.body.prefix === "string" ? req.body.prefix.trim() : "";
    if (phone && !/^\d{10}$/.test(phone)) {
      return res.json({ messagge: "Phone must be 10 digits", variant: "error" });
    }
    if (prefix && !/^\d{1,4}$/.test(prefix)) {
      return res.json({ messagge: "Invalid phone prefix", variant: "error" });
    }
    const updatePayload = { ...req.body };
    if (!isAdminUser(req) && !rolesControl["staff/id"] && !rolesControl.superadmin) {
      delete updatePayload.role;
    }
    
    Users.findByIdAndUpdate(req.params.id, updatePayload, { new: true })
      .then(async (updated) => {
        const target =
          updated ||
          (await Users.findById(req.params.id).select(
            "_id name surname username isStaff isManager isCustomer"
          ));
        await logActivity({
          req,
          action: "member_updated",
          entityType: "user",
          entityId: req.params.id,
          description: formatTeamMemberDescription("updated", target),
          metadata: { role: getUserRoleLabel(target) },
        });
        return res.json({ messagge: title + " Update", variant: "success" });
      })
      .catch((err) =>
        res.json({ messagge: "Error: " + err, variant: "error" })
      );
  } else if (rolesControl["staffonlyyou"]) {
    Users.findOneAndUpdate(
      { _id: req.params.id, "created_user.id": `${req.user._id}`, isCustomer: false },
      req.body
    )
      .then((resdata) => {
        if (resdata)
          return res.json({ messagge: title + " Update", variant: "success" });
        res.json({ messagge: "You are not authorized, go away!", variant: "error" });
      })
      .catch((err) =>
        res.json({ messagge: "Error: " + err, variant: "error" })
      );
  } else {
    res.status(403).json({
      message: { messagge: "You are not authorized, go away!", variant: "error" },
    });
  }
};

// delete a staff / manager from users collection
exports.deleteById = async (req, res) => {
  const rolesControl = req.user.role;
  if (rolesControl["staffdelete"] || isAdminUser(req) || rolesControl.superadmin) {
    try {
      if (String(req.params.id) === String(req.user._id)) {
        return res.status(400).json({
          messagge: "You cannot delete your own account",
          variant: "error",
        });
      }
      const removed = await Users.findOne({ _id: req.params.id, isCustomer: false });
      await Users.findOneAndDelete({ _id: req.params.id, isCustomer: false });
      await logActivity({
        req,
        action: "member_deleted",
        entityType: "user",
        entityId: req.params.id,
        description: formatTeamMemberDescription("deleted", removed),
        metadata: { role: getUserRoleLabel(removed) },
      });
      return res.json({ messagge: title + " Deleted", variant: "info" });
    } catch (err) {
      return res.json({ messagge: "Error: " + err, variant: "error" });
    }
  } else {
    res.status(403).json({
      message: { messagge: "You are not authorized, go away!", variant: "error" },
    });
  }
};

// toggle isActive for a staff / manager
exports.updateActive = async (req, res) => {
  const rolesControl = req.user.role;
  if (
    !rolesControl["staff/id"] &&
    !rolesControl["staffdelete"] &&
    !isAdminUser(req) &&
    !rolesControl.superadmin
  ) {
    return res.status(403).json({
      message: { messagge: "You are not authorized, go away!", variant: "error" },
    });
  }
  try {
    if (String(req.params.id) === String(req.user._id)) {
      return res.status(400).json({
        messagge: "You cannot block or unblock your own account",
        variant: "error",
      });
    }
    const raw = req.body?.isActive;
    const isActive =
      typeof raw === "boolean" ? raw : raw === true || raw === "true";
    const target = await Users.findById(req.params.id).select(
      "_id name surname username isCustomer isStaff isManager"
    );
    if (!target || target.isCustomer) {
      return res
        .status(404)
        .json({ messagge: "User not found", variant: "error" });
    }
    await Users.findByIdAndUpdate(req.params.id, { $set: { isActive } });
    await logActivity({
      req,
      action: "member_status_updated",
      entityType: "user",
      entityId: req.params.id,
      description: formatTeamMemberDescription(
        isActive ? "activated" : "deactivated",
        target
      ),
      metadata: { isActive, role: getUserRoleLabel(target) },
    });
    return res.json({ messagge: title + " Update", variant: "success" });
  } catch (err) {
    return res
      .status(500)
      .json({ messagge: "Error: " + err, variant: "error" });
  }
};

export default exports;
