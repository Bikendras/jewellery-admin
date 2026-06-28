import moment from "moment";
import crypto from "crypto";

import PhonepeWebhook from "../models/phonepeWebhook.model.js";
import Orders from "../models/orders.model.js";
import OrderPayment from "../models/orderPayment.model.js";
import OrderStatus from "../models/orderstatus.model.js";
import { fulfillOrderInventory } from "../utils/metalComponentStock.js";
import Basket from "../models/basket.model.js";
import Customer from "../models/customer.model.js";
import OrderRefund from "../models/orderRefund.model.js";
import GiftCard from "../models/giftCard.model.js";

import paymentController from "./payment.js";
import { notifyCustomerCommunication } from "../utils/customerOrderNotify.js";
import {
  buildBasket as buildBasketUtil,
  basketLineToBuildInput,
} from "../utils/basketBuilder.js";
import { logPaymentEvent } from "../utils/paymentLogger.js";

const exports = {};

exports.addPhonepeResponse = async (req, res) => {
    var postData = req.body;
    const verifyHeader = req.get('X-VERIFY')
    var phonepayData = new PhonepeWebhook({
        verifyHeader: verifyHeader,
        response: postData
    });
    await phonepayData.save();
    if(postData?.response){
        phonepayData.responseString = postData.response;
        const decodedRequestBodyString = Buffer.from(postData.response, "base64");
        const responseJson = JSON.parse(decodedRequestBodyString.toString());
        phonepayData.responseJson = responseJson;
        phonepayData.success = responseJson?.success;
        phonepayData.message = responseJson?.message;
        phonepayData.code = responseJson?.code;
        phonepayData.data = responseJson?.data;
        phonepayData.merchantId = responseJson?.data?.merchantId;
        phonepayData.merchantTransactionId = responseJson?.data?.merchantTransactionId;
        phonepayData.transactionId = responseJson?.data?.transactionId;
        phonepayData.amount = responseJson?.data?.amount;
        phonepayData.state = responseJson?.data?.state;
        phonepayData.responseCode = responseJson?.data?.responseCode;
        phonepayData.paymentInstrument = responseJson?.data?.paymentInstrument;
    }

    await phonepayData.save();
    
    var orderId = phonepayData?.data?.merchantTransactionId;
    let orderDetails
    try{
        orderDetails = await Orders.findOne({
            orderNumber: orderId
        }).populate("customer");
    }
    catch(error){}
    //if order payment
    if(orderDetails){
        await updateOrderStatus(orderDetails, phonepayData);
    }
    else{
        let refundOrderDetails
        try{
            refundOrderDetails = await OrderRefund.findOne({
                _id: orderId
            });
        }
        catch(error){}
        
        if(refundOrderDetails){
            await updateRefundStatus(refundOrderDetails, phonepayData);
        }
        else{
            var giftCardDetails = await GiftCard.findOne({_id: orderId});
            if(giftCardDetails){
                await updateGiftCardStatus(giftCardDetails, phonepayData);
            }
        }
    }

    res.sendStatus(200);
}

// Razorpay Webhook
// Configure Razorpay dashboard webhook to point to: <PUBLIC_URL>/webhook/razorpay
// Set env: RAZORPAY_WEBHOOK_SECRET (webhook secret from Razorpay)
exports.addRazorpayResponse = async (req, res) => {
    try{
        const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
        if (!secret) {
            // If not configured, accept 200 to avoid retries but log to server console
            console.log("razorpay webhook: missing RAZORPAY_WEBHOOK_SECRET");
            await logPaymentEvent({
              gateway: "razorpay",
              direction: "inbound",
              action: "webhook_event",
              status: "failed",
              eventType: req.body?.event || null,
              headers: { "x-razorpay-signature": req.get("X-Razorpay-Signature") },
              request: req.body || {},
              ip: req.ip,
              error: { message: "missing_webhook_secret" },
            });
            return res.sendStatus(200);
        }
        const signature = req.get("X-Razorpay-Signature");
        const bodyString = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
        const expected = crypto.createHmac("sha256", secret).update(bodyString).digest("hex");
        if (!signature || signature !== expected) {
            console.log("razorpay webhook: signature mismatch");
            await logPaymentEvent({
              gateway: "razorpay",
              direction: "inbound",
              action: "webhook_event",
              status: "failed",
              eventType: req.body?.event || null,
              headers: { "x-razorpay-signature": signature },
              request: req.body || {},
              ip: req.ip,
              error: { message: "signature_mismatch" },
            });
            return res.sendStatus(200);
        }

        const event = req.body;
        const eventType = event?.event;
        const paymentEntity = event?.payload?.payment?.entity;
        const orderEntity = event?.payload?.order?.entity;
        const rpOrderId = paymentEntity?.order_id || orderEntity?.id;

        if (!rpOrderId) {
            return res.sendStatus(200);
        }

        await logPaymentEvent({
          gateway: "razorpay",
          direction: "inbound",
          action: "webhook_event",
          status: "info",
          eventType,
          gatewayOrderId: rpOrderId,
          gatewayPaymentId: paymentEntity?.id || null,
          headers: { "x-razorpay-signature": signature },
          request: event,
          ip: req.ip,
        });

        const orderPaymentDetails = await OrderPayment.findOne({ "paymentGatewayOrderDetails.id": rpOrderId }).lean();
        if (!orderPaymentDetails?.order) {
            // Not an order payment we know (could be other flows)
            await logPaymentEvent({
              gateway: "razorpay",
              direction: "internal",
              action: "webhook_unmapped_order",
              status: "failed",
              eventType,
              gatewayOrderId: rpOrderId,
              gatewayPaymentId: paymentEntity?.id || null,
              response: { message: "order_not_found_for_gateway_order" },
              ip: req.ip,
            });
            return res.sendStatus(200);
        }

        const orderDetails = await Orders.findById(orderPaymentDetails.order).populate("customer").catch(()=>null);
        if (!orderDetails) return res.sendStatus(200);

        // Fetch mutable payment doc
        const orderPaymentDoc = await OrderPayment.findOne({ order: orderDetails._id }).catch(()=>null);
        if (!orderPaymentDoc) return res.sendStatus(200);

        // Avoid double-processing
        if (orderPaymentDoc.isPaymentAmountPaid === true) {
            await logPaymentEvent({
              gateway: "razorpay",
              direction: "internal",
              action: "webhook_duplicate",
              status: "info",
              eventType,
              orderId: orderDetails?._id,
              orderNumber: orderDetails?.orderNumber,
              customerId: orderDetails?.customer?._id || null,
              gatewayOrderId: rpOrderId,
              gatewayPaymentId: paymentEntity?.id || null,
              response: { message: "already_paid" },
              ip: req.ip,
            });
            return res.sendStatus(200);
        }

        // Determine success/failure from webhook
        // Typical events:
        // - payment.captured -> success
        // - payment.failed -> failed
        // - order.paid -> success (if captured)
        let statusType = null;
        if (eventType === "payment.captured") {
            statusType = "success";
        } else if (eventType === "order.paid") {
            return res.sendStatus(200);
        } else if (eventType === "payment.failed") {
            statusType = "failed";
        } else if (eventType === "refund.processed") {
            // Update refund status (full/partial)
            const refundEntity = event?.payload?.refund?.entity;
            const refundId = refundEntity?.id;
            if (refundId) {
              const refundRow = await OrderRefund.findOne({
                refundGatewayTransactionId: refundId,
              }).catch(() => null);
              if (refundRow) {
                refundRow.paymentGatewayStatus = "processed";
                refundRow.isRefundAmountPaid = true;
                refundRow.refundPaidOn = new Date();
                refundRow.paymentGatewayResponse = event;
                await refundRow.save();
                await logPaymentEvent({
                  gateway: "razorpay",
                  direction: "internal",
                  action: "refund_processed",
                  status: "success",
                  orderId: refundRow.order,
                  gatewayPaymentId: refundEntity?.payment_id || null,
                  eventType,
                  response: { refundId },
                  ip: req.ip,
                });
              }
            }
            return res.sendStatus(200);
        } else {
            // Ignore other events for now
            return res.sendStatus(200);
        }

        await updateOrderStatusFromRazorpay(orderDetails, orderPaymentDoc, statusType, event);
        await logPaymentEvent({
          gateway: "razorpay",
          direction: "internal",
          action: "webhook_processed",
          status: statusType === "success" ? "success" : "failed",
          eventType,
          orderId: orderDetails?._id,
          orderNumber: orderDetails?.orderNumber,
          customerId: orderDetails?.customer?._id || null,
          gatewayOrderId: rpOrderId,
          gatewayPaymentId: paymentEntity?.id || null,
          response: { statusType },
          ip: req.ip,
        });
        return res.sendStatus(200);
    }
    catch(error){
        console.log("razorpay webhook error:", error?.message || error);
        await logPaymentEvent({
          gateway: "razorpay",
          direction: "internal",
          action: "webhook_error",
          status: "failed",
          eventType: req.body?.event || null,
          request: req.body || {},
          ip: req.ip,
          error: { message: error?.message || String(error) },
        });
        return res.sendStatus(200);
    }
}

const updateOrderStatusFromRazorpay = async(orderDetails, orderPaymentDetails, type, webhookEvent) =>{
    let user = orderDetails.customer;
    const customerId = user?._id ?? user;
    if (customerId && (!user || user.email === undefined)) {
        user = await Customer.findById(customerId).catch(() => null);
    }
    const orderId = orderDetails._id;
    const paymentEntity = webhookEvent?.payload?.payment?.entity;
    const gatewayTxnId = paymentEntity?.id;

    // Update payment record
    orderPaymentDetails.paymentGatewayStatus = type;
    orderPaymentDetails.paymentGatewayResponse = webhookEvent;
    if (type === "success") {
        orderPaymentDetails.isPaymentAmountPaid = true;
        orderPaymentDetails.paymentPaidOn = new Date();
        orderPaymentDetails.gatewayTransactionId = gatewayTxnId;
    }
    await orderPaymentDetails.save();

    if (type === "success") {
        // Update order status -> confirmed
        var confirmedOrderStatus = await OrderStatus.findOne({ type: "confirmed" });
        orderDetails.orderStatus = confirmedOrderStatus;
        await orderDetails.save();

        try {
            await fulfillOrderInventory(orderId, orderDetails.orderNumber);
        } catch (e) {
            console.log("fulfillOrderInventory (razorpay webhook) failed:", e?.message || e);
        }

        try {
            if (user) {
                await notifyCustomerCommunication(user, {
                    type: "payment_success",
                    title: "Payment successful",
                    body: `Payment received for order #${orderDetails.orderNumber}.`,
                    data: {
                        orderId: String(orderDetails._id),
                        orderNumber: orderDetails.orderNumber,
                    },
                    emailTemplate: "paymentSuccess",
                    emailDataExtra: { orderId: orderDetails.orderNumber },
                });
            }
        } catch (e) {
            console.log("payment success notify failed:", e?.message || e);
        }

        try {
            await paymentController.placeOrderNotification(orderDetails, user || {}, null);
        } catch (e) {
            console.log("placeOrderNotification (razorpay webhook) failed:", e?.message || e);
        }
        try {
            if (typeof paymentController.recordCouponUsage === "function") {
                await paymentController.recordCouponUsage(orderDetails);
            }
        } catch (e) {
            console.log("recordCouponUsage (razorpay webhook) failed:", e?.message || e);
        }
    } else if (user) {
        try {
            const failedOrderStatus = await OrderStatus.findOne({ type: "failed" });
            if (failedOrderStatus) {
                orderDetails.orderStatus = failedOrderStatus;
                await orderDetails.save();
            }
        } catch (e) {
            console.log("razorpay failed status update failed:", e?.message || e);
        }

        try {
            await notifyCustomerCommunication(user, {
                type: "payment_failed",
                title: "Payment failed",
                body: `Payment for order #${orderDetails.orderNumber} was not successful.`,
                data: {
                    orderId: String(orderDetails._id),
                    orderNumber: orderDetails.orderNumber,
                },
                emailTemplate: "paymentFailed",
                emailDataExtra: { orderId: orderDetails.orderNumber },
            });
        } catch (e) {
            console.log("payment failed notify failed:", e?.message || e);
        }
    }

    if (type === "success" && customerId) {
        try{
            const checkoutVariantIds = Array.isArray(orderPaymentDetails?.checkoutVariantIds)
              ? orderPaymentDetails.checkoutVariantIds.map((x)=>String(x))
              : [];
            if(checkoutVariantIds.length>0){
                const userBasket = await Basket.findOne({customer_id: customerId}).lean();
                const remaining = (Array.isArray(userBasket?.products)?userBasket.products:[]).filter(
                    (p)=> !checkoutVariantIds.includes(String(p?.selectedVariant))
                );
                const customerDoc = user && user._id ? user : await Customer.findById(customerId).catch(()=>null);
                await buildBasketUtil({
                    products: remaining.map((p) => basketLineToBuildInput(p)),
                    shipping_address: userBasket?.shipping_address || {},
                    billing_address: userBasket?.billing_address || {},
                    shipToDiffAddress: userBasket?.shipToDiffAddress || false,
                    useWalletCredits: userBasket?.useWalletCredits || false,
                    // Drop the consumed coupon from the basket so the (now used) one-time
                    // coupon doesn't auto-reapply on the next checkout.
                    couponCode: null,
                    // Gift wrap & order note belong to this order — reset for next checkout.
                    giftWrap: false,
                    note: "",
                    paymentType: userBasket?.paymentType || "gateway",
                }, customerDoc, {persist:true});
            } else {
                await Basket.emptyBasket(customerId);
            }
        }
        catch(e){
            await Basket.emptyBasket(customerId);
        }
    }
}

const updateGiftCardStatus = async (giftCardDetails, phonepayData) =>{
    var type = phonepayData?.code=="PAYMENT_SUCCESS" ? "success" : "failed";
    giftCardDetails.paymentGatewayResponse = phonepayData?.responseJson;
    giftCardDetails.refundGatewayTransactionId = phonepayData?.data?.transactionId;
    giftCardDetails.paymentGatewayStatus = type;
    if(phonepayData?.code=="PAYMENT_SUCCESS"){
        let giftCode = await GiftCard.createUniqueCode();
        giftCardDetails.giftCode = giftCode;
        giftCardDetails.giftCodeGenerated = true;
        giftCardDetails.boughtOn = new Date();
    }
    await giftCardDetails.save();
}
const updateRefundStatus = async (refundOrderDetails, phonepeRefund) =>{
    refundOrderDetails.paymentGatewayResponse = phonepeRefund?.responseJson;
    refundOrderDetails.refundGatewayTransactionId = phonepeRefund?.data?.transactionId;
    refundOrderDetails.paymentGatewayStatus = phonepeRefund?.code=="PAYMENT_SUCCESS"?"success":phonepeRefund?.code;
    if(phonepeRefund?.code=="PAYMENT_SUCCESS"){
        refundOrderDetails.isRefundAmountPaid = true;
        refundOrderDetails.refundPaidOn = new Date();
    }
    await refundOrderDetails.save();
}
const updateOrderStatus = async (orderDetails, phonepayData) =>{
        let user = orderDetails.customer;
        const customerId = user?._id ?? user;
        if (customerId && (!user || user.email === undefined)) {
          user = await Customer.findById(customerId).catch(() => null);
        }
        const orderId = orderDetails._id;
        var type = phonepayData?.code=="PAYMENT_SUCCESS" ? "success" : "failed";
        //update orderPayment
        await OrderPayment.updatePaymentResponse(orderId, type, phonepayData?.responseJson, phonepayData?.data?.merchantTransactionId);
        if(type=="success"){
            //update order status
            var confirmedOrderStatus = await OrderStatus.findOne({type:"confirmed"});
            orderDetails.orderStatus = confirmedOrderStatus;
            await orderDetails.save();

            await fulfillOrderInventory(orderId, orderDetails.orderNumber);

            try {
              if (user) {
                await notifyCustomerCommunication(user, {
                  type: "payment_success",
                  title: "Payment successful",
                  body: `Payment received for order #${orderDetails.orderNumber}.`,
                  data: {
                    orderId: String(orderDetails._id),
                    orderNumber: orderDetails.orderNumber,
                  },
                  emailTemplate: "paymentSuccess",
                  emailDataExtra: { orderId: orderDetails.orderNumber },
                });
              }
            } catch (e) {
              console.log("payment success notify failed:", e?.message || e);
            }

            //send notifications (customer DB/email/push + admin + SMS + WhatsApp)
            if (user) {
              await paymentController.placeOrderNotification(orderDetails, user, null);
            } else {
              console.log("phonepe webhook: customer not found for order", orderDetails.orderNumber);
            }
            try {
              if (typeof paymentController.recordCouponUsage === "function") {
                await paymentController.recordCouponUsage(orderDetails);
              }
            } catch (e) {
              console.log("recordCouponUsage (phonepe webhook) failed:", e?.message || e);
            }
        }
        else if (user) {
            try {
              const failedOrderStatus = await OrderStatus.findOne({ type: "failed" });
              if (failedOrderStatus) {
                orderDetails.orderStatus = failedOrderStatus;
                await orderDetails.save();
              }
            } catch (e) {
              console.log("phonepe failed status update failed:", e?.message || e);
            }

            try {
              await notifyCustomerCommunication(user, {
                type: "payment_failed",
                title: "Payment failed",
                body: `Payment for order #${orderDetails.orderNumber} was not successful.`,
                data: {
                  orderId: String(orderDetails._id),
                  orderNumber: orderDetails.orderNumber,
                },
                emailTemplate: "paymentFailed",
                emailDataExtra: { orderId: orderDetails.orderNumber },
              });
            } catch (e) {
              console.log("payment failed notify failed:", e?.message || e);
            }
        }
        
        if (type === "success" && customerId) {
          try{
            const orderPaymentDetails = await OrderPayment.findOne({order:orderId}).lean();
            const checkoutVariantIds = Array.isArray(orderPaymentDetails?.checkoutVariantIds)
              ? orderPaymentDetails.checkoutVariantIds.map((x)=>String(x))
              : [];
            if(checkoutVariantIds.length>0){
              const userBasket = await Basket.findOne({customer_id: customerId}).lean();
              const remaining = (Array.isArray(userBasket?.products)?userBasket.products:[]).filter(
                (p)=> !checkoutVariantIds.includes(String(p?.selectedVariant))
              );
              const customerDoc = user && user._id ? user : await Customer.findById(customerId).catch(()=>null);
              await buildBasketUtil({
                products: remaining.map((p) => basketLineToBuildInput(p)),
                shipping_address: userBasket?.shipping_address || {},
                billing_address: userBasket?.billing_address || {},
                shipToDiffAddress: userBasket?.shipToDiffAddress || false,
                useWalletCredits: userBasket?.useWalletCredits || false,
                couponCode: null,
                giftWrap: false,
                note: "",
                paymentType: userBasket?.paymentType || "gateway",
              }, customerDoc, {persist:true});
            }
            else{
              await Basket.emptyBasket(customerId);
            }
          }
          catch(e){
            await Basket.emptyBasket(customerId);
          }
        }
}

export default exports;