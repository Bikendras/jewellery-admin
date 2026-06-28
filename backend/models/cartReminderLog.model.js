import mongoose from "mongoose";

const Schema = mongoose.Schema;

const CartReminderLogSchema = new Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
      index: true,
    },
    basketId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Basket",
      required: true,
      index: true,
    },
    type: {
      // cart_abandoned, cart_still_in_cart, cart_price_drop, cart_low_stock, cart_coupon_suggestion, cart_coupon_expiry, cart_offer_expiry
      type: String,
      required: true,
      index: true,
    },
    key: {
      // dedupe key per type (e.g. variant id + price, coupon code + expiry)
      type: String,
      required: true,
    },
    meta: {
      type: Object,
      default: {},
    },
    sentAt: {
      type: Date,
      default: () => new Date(),
      index: true,
    },
  },
  { collection: "cart_reminder_logs", timestamps: true }
);

CartReminderLogSchema.index(
  { customerId: 1, type: 1, key: 1 },
  { unique: true }
);
CartReminderLogSchema.index({ basketId: 1, sentAt: -1 });

const CartReminderLog = mongoose.model("CartReminderLog", CartReminderLogSchema);
export default CartReminderLog;

