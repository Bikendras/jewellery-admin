import mongoose from "mongoose";

const NotificationSchema = new mongoose.Schema(
  {
    recipientType: {
      type: String,
      required: true,
      enum: ["customer", "user"], // customer = Customers collection, user = Users collection (admin/staff/manager)
      index: true,
    },
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    role: {
      // only for recipientType="user"
      type: String,
      enum: ["admin", "staff", "manager"],
      default: undefined,
      index: true,
    },
    type: {
      // event key
      type: String,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
    },
    body: {
      type: String,
      required: true,
    },
    data: {
      type: Object,
      default: {},
    },
    channel: {
      // how it was generated; real-time push may fail but record stays
      type: String,
      enum: ["system", "fcm", "email", "whatsapp"],
      default: "system",
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  { collection: "notifications", timestamps: true }
);

NotificationSchema.index({ recipientType: 1, recipientId: 1, createdAt: -1 });

// Allow role to be empty for customer notifications.
NotificationSchema.path("role").validate(function (v) {
  if (this.recipientType !== "user") {
    return v === undefined || v === null || v === "";
  }
  return v === "admin" || v === "staff" || v === "manager";
}, "Invalid role for notification recipient");

const Notification = mongoose.model("Notification", NotificationSchema);
export default Notification;

