import OrderStatus from "../models/orderstatus.model.js";

const REQUIRED_STATUSES = [
  {
    type: "pending",
    title: "Pending",
    order: 1,
    colorCode: "#f5a623",
    className: "status-pending",
  },
  {
    type: "confirmed",
    title: "Confirmed",
    order: 2,
    colorCode: "#1890ff",
    className: "status-confirmed",
  },
  {
    type: "in_transit",
    title: "In Transit",
    order: 3,
    colorCode: "#722ed1",
    className: "status-in-transit",
  },
  {
    type: "packed",
    title: "Packed",
    order: 4,
    colorCode: "#13c2c2",
    className: "status-packed",
  },
  {
    type: "delivered",
    title: "Delivered",
    order: 5,
    colorCode: "#52c41a",
    className: "status-delivered",
  },
  {
    type: "cancelled",
    title: "Cancelled",
    order: 6,
    colorCode: "#bfbfbf",
    className: "status-cancelled",
  },
  {
    type: "failed",
    title: "Failed",
    order: 7,
    colorCode: "#ff4d4f",
    className: "status-failed",
  },
];

const SYSTEM_USER_REF = {
  id: "system",
  name: "System",
  username: "system",
};

export async function seedOrderStatuses() {
  for (const status of REQUIRED_STATUSES) {
    try {
      const existing = await OrderStatus.findOne({ type: status.type });
      if (existing) {
        let changed = false;
        if (!existing.title) {
          existing.title = status.title;
          changed = true;
        }
        if (!existing.colorCode && status.colorCode) {
          existing.colorCode = status.colorCode;
          changed = true;
        }
        if (!existing.className && status.className) {
          existing.className = status.className;
          changed = true;
        }
        if (
          (existing.order == null || existing.order === undefined) &&
          status.order != null
        ) {
          existing.order = status.order;
          changed = true;
        }
        if (changed) await existing.save().catch(() => {});
        continue;
      }
      await OrderStatus.create({
        ...status,
        created_user: SYSTEM_USER_REF,
      });
      console.log(`seedOrderStatuses: inserted '${status.type}' (${status.title})`);
    } catch (err) {
      console.log(
        `seedOrderStatuses: failed for '${status.type}'`,
        err?.message || err
      );
    }
  }
}

export default seedOrderStatuses;
