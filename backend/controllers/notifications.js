import mongoose from "mongoose";
import Notification from "../models/notification.model.js";
import Users from "../models/users.model.js";

const exports = {};

function getUserRoleLabel(userDoc) {
  if (!userDoc) return null;
  // Admin identification rule used in this project:
  // isCustomer, isStaff, isManager are all false => admin user
  if (!userDoc.isCustomer && !userDoc.isStaff && !userDoc.isManager) return "admin";
  if (userDoc.isManager) return "manager";
  if (userDoc.isStaff) return "staff";
  return null;
}

// Customer portal: list my notifications
exports.getMyCustomerNotifications = async (req, res) => {
  try {
    const customerId = req.user?._id;
    if (!customerId || !mongoose.Types.ObjectId.isValid(String(customerId))) {
      return res.status(401).json({ messagge: "Unauthorized", variant: "error" });
    }
    const page = Math.max(1, Number.parseInt(String(req.query?.page ?? "1"), 10) || 1);
    const limitRaw = Number.parseInt(String(req.query?.limit ?? "20"), 10);
    const limit = Math.min(Math.max(Number.isFinite(limitRaw) ? limitRaw : 20, 1), 200);
    const filter = {
      recipientType: "customer",
      recipientId: customerId,
    };
    const total = await Notification.countDocuments(filter);
    const skip = (page - 1) * limit;
    const rows = await Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean()
      .exec();
    return res.json({ notifications: rows, total, page, limit });
  } catch (err) {
    return res.status(500).json({ messagge: "Error: " + err, variant: "error" });
  }
};

// Admin portal: list my notifications (admin/staff/manager)
exports.getMyUserNotifications = async (req, res) => {
  try {
    const userId = req.user?._id;
    if (!userId || !mongoose.Types.ObjectId.isValid(String(userId))) {
      return res.status(401).json({ messagge: "Unauthorized", variant: "error" });
    }
    const userDoc = await Users.findById(userId)
      .select("isCustomer isStaff isManager")
      .lean();
    const role = getUserRoleLabel(userDoc);
    const limit = Math.min(Number(req.query?.limit || 50) || 50, 200);
    const rows = await Notification.find({
      recipientType: "user",
      recipientId: userId,
      ...(role ? { role } : {}),
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean()
      .exec();
    return res.json(rows);
  } catch (err) {
    return res.status(500).json({ messagge: "Error: " + err, variant: "error" });
  }
};

// Mark a notification read (customer or user)
exports.markRead = async (req, res) => {
  try {
    const notifId = req.params.id;
    if (!notifId || !mongoose.Types.ObjectId.isValid(String(notifId))) {
      return res.status(400).json({ messagge: "Invalid notification id", variant: "error" });
    }
    const actorId = req.user?._id;
    if (!actorId) {
      return res.status(401).json({ messagge: "Unauthorized", variant: "error" });
    }

    // Allow markRead if the notification belongs to the current actor
    const updated = await Notification.findOneAndUpdate(
      {
        _id: notifId,
        $or: [
          { recipientType: "customer", recipientId: actorId },
          { recipientType: "user", recipientId: actorId },
        ],
      },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true }
    ).lean();

    if (!updated) {
      return res.status(404).json({ messagge: "Notification not found", variant: "error" });
    }
    return res.json({ messagge: "OK", variant: "success", data: updated });
  } catch (err) {
    return res.status(500).json({ messagge: "Error: " + err, variant: "error" });
  }
};

export default exports;

