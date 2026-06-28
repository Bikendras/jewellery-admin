import ReturnStatus from "../models/orderReturnStatus.model.js";

const REQUIRED_RETURN_STATUSES = [
  {
    type: "pending",
    title: "Return Pending",
    order: 1,
    colorCode: "#f5a623",
    className: "status-return-pending",
  },
  {
    type: "confirmed",
    title: "Return Confirmed",
    order: 2,
    colorCode: "#1890ff",
    className: "status-return-confirmed",
  },
  {
    type: "packed",
    title: "Return In Transit",
    order: 3,
    colorCode: "#722ed1",
    className: "status-return-in-transit",
  },
  {
    type: "received",
    title: "Return Recieved",
    order: 4,
    colorCode: "#52c41a",
    className: "status-return-received",
  },
  {
    type: "refunded",
    title: "Refund Processed",
    order: 5,
    colorCode: "#389e0d",
    className: "status-return-refunded",
  },
  {
    type: "cancelled",
    title: "Return Cancelled",
    order: 6,
    colorCode: "#bfbfbf",
    className: "status-return-cancelled",
  },
];

const SYSTEM_USER_REF = {
  id: "system",
  name: "System",
  username: "system",
};

export async function seedReturnOrderStatuses() {
  for (const status of REQUIRED_RETURN_STATUSES) {
    try {
      const existing = await ReturnStatus.findOne({ type: status.type });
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
      await ReturnStatus.create({
        ...status,
        created_user: SYSTEM_USER_REF,
      });
      console.log(
        `seedReturnOrderStatuses: inserted '${status.type}' (${status.title})`,
      );
    } catch (err) {
      console.log(
        `seedReturnOrderStatuses: failed for '${status.type}'`,
        err?.message || err,
      );
    }
  }
}

export default seedReturnOrderStatuses;
