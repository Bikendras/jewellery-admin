import Razorpay from "razorpay";

const exports = {};

var instance = new Razorpay({
  key_id: process.env.RAZORPAY_KEY,
  key_secret: process.env.RAZORPAY_SECRET,
});

function toPaise(rupees) {
  return Math.round((Number(rupees) + Number.EPSILON) * 100);
}

function buildRefundReceipt(receiptSeed) {
  const base = String(receiptSeed || "refund")
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 24);
  const receipt = `rf_${base}_${Date.now()}`.slice(0, 40);
  return receipt;
}

function formatInrFromPaise(paise) {
  return `₹${(Number(paise) / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

async function fetchAccountBalancePaise() {
  const key = process.env.RAZORPAY_KEY;
  const secret = process.env.RAZORPAY_SECRET;
  if (!key || !secret) return null;

  const auth = Buffer.from(`${key}:${secret}`).toString("base64");
  const res = await fetch("https://api.razorpay.com/v1/balance", {
    headers: { Authorization: `Basic ${auth}` },
  });
  if (!res.ok) return null;
  const data = await res.json();
  const available =
    Number(data?.balance || 0) + Number(data?.refund_credits || 0);
  return Number.isFinite(available) ? available : null;
}

exports.isTestMode = () =>
  String(process.env.RAZORPAY_KEY || "").startsWith("rzp_test_");

exports.createOrder = async(price, orderId) =>{
    try{
        var razorpayOrder = await instance.orders.create({
            amount: toPaise(price),
            currency: "INR",
            receipt: String(orderId).slice(0, 40),
        });
        return razorpayOrder;
    }
    catch(error){
        return false
    }
}

exports.fetchPayment = async (paymentId) => {
  try {
    return await instance.payments.fetch(paymentId);
  } catch (error) {
    const description =
      error?.error?.description ||
      error?.description ||
      error?.message ||
      "Failed to fetch Razorpay payment";
    return { error: description, raw: error?.error || error };
  }
};

exports.refundPayment = async(paymentId, amountInRupees, receiptSeed) =>{
    try{
        const payment = await instance.payments.fetch(paymentId);
        if (!payment || payment.error) {
          const description =
            payment?.error ||
            "Unable to load Razorpay payment for refund";
          return { error: description, raw: payment?.raw };
        }

        const status = String(payment.status || "").toLowerCase();
        if (status !== "captured") {
          return {
            error: `Payment is not refundable (status: ${payment.status || "unknown"})`,
            raw: { status: payment.status },
          };
        }

        const capturedPaise = Number(payment.amount) || 0;
        const refundedPaise = Number(payment.amount_refunded) || 0;
        const remainingPaise = Math.max(0, capturedPaise - refundedPaise);

        if (remainingPaise <= 0) {
          return {
            error: "Payment is already fully refunded on Razorpay",
            raw: { amount: capturedPaise, amount_refunded: refundedPaise },
          };
        }

        const requestedPaise =
          amountInRupees == null || Number(amountInRupees) <= 0
            ? remainingPaise
            : toPaise(amountInRupees);

        const refundPaise = Math.min(requestedPaise, remainingPaise);

        const availableBalancePaise = await fetchAccountBalancePaise();
        if (
          availableBalancePaise != null &&
          availableBalancePaise < refundPaise
        ) {
          return {
            error: `Insufficient Razorpay account balance for this refund. Available: ${formatInrFromPaise(availableBalancePaise)}, required: ${formatInrFromPaise(refundPaise)}. Add refund credits or wait for settlements in your Razorpay Dashboard, or use "Refund to wallet" instead.`,
            code: "INSUFFICIENT_RAZORPAY_BALANCE",
            raw: {
              availableBalancePaise,
              refundPaise,
            },
          };
        }

        const refundPayload = {
          speed: "normal",
          receipt: buildRefundReceipt(receiptSeed),
        };

        if (refundPaise < remainingPaise) {
          refundPayload.amount = refundPaise;
        } else {
          refundPayload.amount = refundPaise;
        }

        const razorpayRefund = await instance.payments.refund(paymentId, refundPayload);
        return {
          ...razorpayRefund,
          refundedPaise: refundPaise,
          remainingPaiseBeforeRefund: remainingPaise,
        };
    }
    catch(error){
        const description =
          error?.error?.description ||
          error?.description ||
          error?.message ||
          "Razorpay refund failed";

        if (String(description).toLowerCase() === "invalid request sent") {
          const availableBalancePaise = await fetchAccountBalancePaise();
          if (availableBalancePaise != null) {
            return {
              error: `Razorpay refund failed — likely insufficient merchant balance (available ${formatInrFromPaise(availableBalancePaise)}). Add refund credits in Razorpay Dashboard or use "Refund to wallet".`,
              code: "INSUFFICIENT_RAZORPAY_BALANCE",
              raw: error?.error || error,
            };
          }
        }

        console.log("razorpay refund error:", description, error?.error || error);
        return { error: description, raw: error?.error || error };
    }
}

export default exports;
