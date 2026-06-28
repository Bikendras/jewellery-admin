import mongoose from "mongoose";

const Schema = mongoose.Schema;

const PaymentTransactionLogSchema = new Schema(
  {
    gateway: {
      type: String,
      required: true,
      index: true, // razorpay / phonepe / stripe etc.
    },
    direction: {
      type: String,
      required: true,
      enum: ["outbound", "inbound", "internal"],
      index: true,
    },
    action: {
      // e.g. create_order, update_payment_response, webhook_event
      type: String,
      required: true,
      index: true,
    },
    status: {
      type: String,
      default: "info",
      index: true, // info / success / failed
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Orders",
      default: null,
      index: true,
    },
    orderNumber: {
      type: String,
      default: null,
      index: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      default: null,
      index: true,
    },
    gatewayOrderId: {
      type: String,
      default: null,
      index: true,
    },
    gatewayPaymentId: {
      type: String,
      default: null,
      index: true,
    },
    eventType: {
      // webhook event name etc.
      type: String,
      default: null,
      index: true,
    },
    request: {
      type: Object,
      default: {},
    },
    response: {
      type: Object,
      default: {},
    },
    headers: {
      type: Object,
      default: {},
    },
    error: {
      type: Object,
      default: null,
    },
    ip: {
      type: String,
      default: null,
    },
  },
  { collection: "payment_transaction_logs", timestamps: true }
);

PaymentTransactionLogSchema.index({ createdAt: -1 });

const PaymentTransactionLog = mongoose.model(
  "PaymentTransactionLog",
  PaymentTransactionLogSchema
);

export default PaymentTransactionLog;

