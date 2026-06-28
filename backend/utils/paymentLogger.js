import PaymentTransactionLog from "../models/paymentTransactionLog.model.js";

export async function logPaymentEvent({
  gateway,
  direction,
  action,
  status = "info",
  orderId = null,
  orderNumber = null,
  customerId = null,
  gatewayOrderId = null,
  gatewayPaymentId = null,
  eventType = null,
  request = {},
  response = {},
  headers = {},
  error = null,
  ip = null,
}) {
  try {
    await new PaymentTransactionLog({
      gateway,
      direction,
      action,
      status,
      orderId,
      orderNumber,
      customerId,
      gatewayOrderId,
      gatewayPaymentId,
      eventType,
      request,
      response,
      headers,
      error,
      ip,
    }).save();
  } catch (e) {
    // Don't break payment flow if logging fails
    console.log("payment log write failed:", e?.message || e);
  }
}

