import mongoose from "mongoose";

const Schema = mongoose.Schema;

/**
 * CouponUsage tracks every successful redemption of a coupon by a user.
 * A coupon is considered "used" by a user only when the order it was
 * applied to has been confirmed/paid. Applying a coupon at checkout
 * but cancelling/failing payment must NOT create a record here.
 */
const CouponUsageSchema = new Schema(
  {
    coupon: {
      type: Schema.Types.ObjectId,
      ref: "Coupons",
      required: true,
      index: true,
    },
    couponCode: {
      type: String,
      trim: true,
      index: true,
    },
    customer: {
      type: Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
      index: true,
    },
    order: {
      type: Schema.Types.ObjectId,
      ref: "Orders",
      index: true,
    },
    discountAmount: {
      type: Number,
      default: 0,
    },
    usedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// One redemption per (coupon, order) — guards against double-write from webhook + frontend.
CouponUsageSchema.index({ coupon: 1, order: 1 }, { unique: true, sparse: true });
// Fast lookup for "has this customer used this coupon?"
CouponUsageSchema.index({ coupon: 1, customer: 1 });

const CouponUsage = mongoose.model("CouponUsage", CouponUsageSchema);

export default CouponUsage;
