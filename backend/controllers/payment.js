import express from "express";
import moment from "moment";

import Paymentmethods from "../models/paymentmethods.model.js";
import Products from "../models/products.model.js";
import Basket from "../models/basket.model.js";
import Cargoes from "../models/cargoes.model.js";
import Orders from "../models/orders.model.js";
import Customer from "../models/customer.model.js";
import OrderAddress from "../models/orderAddress.model.js";
import OrderProducts from "../models/orderProducts.model.js";
import OrderPayment from "../models/orderPayment.model.js";
import ProductVariants from "../models/productVariants.model.js";
import ProductInventory from "../models/productInventory.model.js";
import OrderStatus from "../models/orderstatus.model.js";
import WalletTransactions from "../models/walletTransactions.model.js";
import WalletTransactionType from "../models/walletTransactionType.model.js";
import Settings from "../models/settings.model.js";
import GiftCard from "../models/giftCard.model.js";
import CouponUsage from "../models/couponUsage.model.js";
import Coupons from "../models/coupons.model.js";

import productPrice from "../utils/productPrice.js";
import {
  fulfillOrderInventory,
  parseBindingKey,
} from "../utils/metalComponentStock.js";
import RazorpayController from "./razorpay.js";
import PhonePeController from "./phonepe.js";
import phoneController from "./phoneController.js";
import emailController from "./email.js";
import whatsappController from "./whatsappController.js";
// Real-time FCM push is centralised inside `createCustomerNotification`
// (see ../utils/notificationService.js); per-event FCM helpers are not
// imported here anymore.
import { createCustomerNotification } from "../utils/notificationService.js";
import { notifyAdmins } from "../utils/adminNotify.js";
import { notifyCustomerCommunication } from "../utils/customerOrderNotify.js";
import { attachOrderEmailProductImage } from "../utils/orderEmailProductImage.js";
import crypto from "crypto";
import {
  buildBasket as buildBasketUtil,
  basketLineToBuildInput,
} from "../utils/basketBuilder.js";
import { logPaymentEvent } from "../utils/paymentLogger.js";
import computeOverallDiscountForLine from "../utils/orderProductOverallDiscount.js";
import { saveOrderProductFromBasketLine } from "../utils/orderProductLine.js";

const { getPriceDetails, getMetalRowPriceDetails } = productPrice;

/** Keep metal-finish binding keys from checkout payload when basket snapshot omitted them. */
function mergeCheckoutLineBindings(products, reqBody) {
  const byVariant = new Map();
  const checkoutLines = Array.isArray(reqBody?.checkoutLines) ? reqBody.checkoutLines : [];
  for (const line of checkoutLines) {
    const vid = String(line?.selectedVariant || "").trim();
    const key = String(line?.inventoryBindingKey || "").trim();
    if (vid && key) byVariant.set(vid, key);
  }
  const bodyVariant = reqBody?.selectedVariant ? String(reqBody.selectedVariant).trim() : "";
  const bodyKey =
    typeof reqBody?.inventoryBindingKey === "string"
      ? reqBody.inventoryBindingKey.trim()
      : "";
  if (bodyVariant && bodyKey) byVariant.set(bodyVariant, bodyKey);

  return (Array.isArray(products) ? products : []).map((p) => {
    const plain =
      p && typeof p === "object" && typeof p.toObject === "function" ? p.toObject() : { ...p };
    const vid = String(plain?.selectedVariant?._id || plain?.selectedVariant || "");
    const existing = String(plain?.inventoryBindingKey || "").trim();
    const merged = existing || byVariant.get(vid) || "";
    if (!merged) return plain;
    return { ...plain, inventoryBindingKey: merged };
  });
}

async function priceDetailsForBasketLine(product) {
  const variantId = product?.selectedVariant;
  const variant = variantId
    ? await ProductVariants.findById(variantId)
    : null;
  if (!variant) {
    return getPriceDetails(variant);
  }
  const bindingKey = (product?.inventoryBindingKey || "").trim();
  const parsed = parseBindingKey(bindingKey);
  if (parsed?.kind === "metal") {
    return getMetalRowPriceDetails(variant, parsed.id);
  }
  return getPriceDetails(variant);
}
const { orderPlacedSmsAPI } = phoneController;
const { sendEmail } = emailController;
const { orderPlacedWhatsappAPI } = whatsappController;

const router = express.Router();
const exports = {};

const filter_array_in_obj = (arr, criteria) => {
  return arr.filter(function (obj) {
    return Object.keys(criteria).every(function (c) {
      return obj[c] == criteria[c];
    });
  });
};

const getSaveProductsBaskettoOrders = async (
  data = [],
  products = [],
  allBasket = []
) => {
  const BasketAllProducts = [];

  products.map(async (x) => {
    updateProductSaleqty(x.product_id, x.qty);

    const array = data.find((y) => y._id == x.product_id);

    if (array) {
      const resData = array;
      const errorArray = [];
      if (x.selectedVariants !== undefined) {
        const priceMath = filter_array_in_obj(
          resData.variant_products,
          x.selectedVariants
        );

        updateProductQtyVariant(x.product_id, x.selectedVariants, x.qty);

        BasketAllProducts.push({
          _id: resData._id,
          title: resData.title,
          selectedVariants: x.selectedVariants,
          qty: x.qty,
          price: priceMath[0].price,
          before_price: priceMath[0].before_price,
          total_price: x.qty * priceMath[0].price,
          total_discount: x.qty * priceMath[0].before_price,
          error: errorArray,
          seo: resData.seo,
        });
      } else {
        updateProductQtyNormal(x.product_id, x.qty);

        BasketAllProducts.push({
          _id: resData._id,
          title: resData.title,
          selectedVariants: x.selectedVariants,
          qty: x.qty,
          price: resData.price,
          before_price: resData.before_price,
          total_price: x.qty * resData.price,
          total_discount: x.qty * resData.before_price,
          error: errorArray,
          seo: resData.seo,
        });
      }
    }
  });
  allBasket[0].products = BasketAllProducts;
  allBasket[0].orderstatus_id = "6131278e07625b5635a8709f";
  allBasket[0].paymentmethods_id = "6132787ae4c2740b7aff7320";
  allBasket[0].shipping_address =
    allBasket[0].shipping_address.address +
    " " +
    allBasket[0].shipping_address.village_id +
    " " +
    allBasket[0].shipping_address.district_id +
    " " +
    allBasket[0].shipping_address.town_id +
    " " +
    allBasket[0].shipping_address.city_id;
  allBasket[0].billing_address =
    allBasket[0].billing_address.address +
    " " +
    allBasket[0].billing_address.village_id +
    " " +
    allBasket[0].billing_address.district_id +
    " " +
    allBasket[0].billing_address.town_id +
    " " +
    allBasket[0].billing_address.city_id;

  const dataRes = new Orders(allBasket[0]).save();
  return dataRes;
};

const getBasketProductsPrice = async (data = [], products = []) => {
  let basketTotalPrice = 0;

  products.map((x) => {
    const array = data.find((y) => y._id == x.product_id);
    if (array) {
      const resData = array;
      if (x.selectedVariants !== undefined) {
        const priceMath = filter_array_in_obj(
          resData.variant_products,
          x.selectedVariants
        );
        basketTotalPrice = basketTotalPrice + x.qty * priceMath[0].price;
      } else {
        basketTotalPrice = basketTotalPrice + x.qty * resData.price;
      }
    }
  });

  return basketTotalPrice;
};

const calculateOrderAmount = (ids, items) => {
  const price = Products.find({ _id: ids })
    .then(async (res) => await getBasketProductsPrice(res, items))
    .then((price) => price);
  return price;
};

const calculateCargoes = async (cargoes_id) => {
  if (cargoes_id) {
    const cargo_price = await Cargoes.find({ _id: cargoes_id });
    return cargo_price[0].price;
  } else {
    return 0;
  }
};

const updateProductSaleqty = (id, qty) => {
  Products.updateOne(
    { _id: id },
    {
      $inc: { saleqty: qty },
    }
  ).then((data) => data);
};

const updateProductQtyNormal = (id, qty) => {
  Products.updateOne(
    { _id: id },
    {
      $inc: { qty: -qty },
    }
  ).then((data) => data);
};

const updateProductQtyVariant = (id, variants, qty) => {
  Products.updateOne(
    {
      $and: [
        {
          _id: id,
        },
        {
          variant_products: {
            $elemMatch: variants,
          },
        },
      ],
    },
    {
      $inc: {
        "variant_products.$.saleqty": qty,
        "variant_products.$.qty": -qty,
      },
    }
  ).then((data) => console.log(data));
  return;
};

// router.route("/updateqty/:id/:qty").get((req, res) => {
//     const data = updateProductSaleqty(req.params.id, req.params.qty)
//     res.json((data))
// })

exports.stripe = async (req, res) => {
  Paymentmethods.findById("6132787ae4c2740b7aff7320").then(async (resPay) => {
    if (resPay.secret_key != "" && req.body.items.length > 0) {
      const stripe = (await import("stripe")).default(resPay.secret_key);
      const { items, ids, cargoes_id } = req.body;
      const price = await calculateOrderAmount(ids, items);
      const cargo_price = await calculateCargoes(cargoes_id);

      // Create a PaymentIntent with the order amount and currency
      const total_price = Math.round((price + cargo_price) * 100);

      const paymentIntent = await stripe.paymentIntents.create({
        amount: total_price,
        currency: "usd",
        automatic_payment_methods: {
          enabled: true,
        },
      });

      res.json({
        clientSecret: paymentIntent.client_secret,
      });

      return await {
        basket: req.body.allBasket,
        items: items,
        ids: ids,
        clientSecret: paymentIntent.client_secret,
      };
    }
  });
}

exports.stripeokey = async (req, res) => {
  const { ids, items, basket } = req.body;

  Products.find({ _id: ids }).then(async (resData) => {
    const dataNewOrder = await getSaveProductsBaskettoOrders(
      resData,
      items,
      basket
    );
    res.json(dataNewOrder);
  });
}

exports.stripeokeyconfirm = async (req, res) => {
  Paymentmethods.findById("6132787ae4c2740b7aff7320").then(async (resPay) => {
    if (resPay.secret_key != "" && req.params.pi_key != "") {
      const stripe = (await import("stripe")).default(resPay.secret_key);

      const paymentIntent = await stripe.paymentIntents.retrieve(
        req.params.pi_key
      );

      return res.json(paymentIntent);
    }
  });
}
exports.stripeconfirm = (req, res) => {
  Orders.find(req.params)
    .then((data) => res.json(data))
    .catch((err) =>
      res.status(400).json({
        messagge: "Error: " + err,
        variant: "error",
      })
    );
}


exports.updatePaymentResponse = async (req, res) => {
  var user = req.user;
  try {
    var {
      orderId,
      type,
      result
    } = req.body;
    console.log(type,orderId,'-------orderId-------',result);
    await logPaymentEvent({
      gateway: "razorpay",
      direction: "inbound",
      action: "update_payment_response",
      status: "info",
      orderId,
      customerId: user?._id,
      gatewayOrderId: result?.razorpay_order_id || null,
      gatewayPaymentId: result?.razorpay_payment_id || null,
      request: { orderId, type, result },
      ip: req.ip,
    });

    var orderDetails = await Orders.findOne({
      customer: user,
      _id: orderId
    });
    if (orderDetails) {
      var orderPaymentDetails = await OrderPayment.findOne({ order: orderId });
      if (!orderPaymentDetails) {
        return res.json({
          success: false,
          message: "Payment record not found for this order",
        });
      }

      if (orderPaymentDetails.isPaymentAmountPaid === true) {
        return res.json({
          success: true,
          result: orderDetails,
          message: "Already processed",
        });
      }
      // Razorpay signature verification (if Razorpay payload present)
      // Expected signature: HMAC_SHA256(order_id + "|" + payment_id, RAZORPAY_SECRET)
      const rpOrderId = result?.razorpay_order_id;
      const rpPaymentId = result?.razorpay_payment_id;
      const rpSignature = result?.razorpay_signature;
      if (rpOrderId && rpPaymentId && rpSignature) {
        const expectedOrderId = orderPaymentDetails?.paymentGatewayOrderDetails?.id;
        if (expectedOrderId && String(expectedOrderId) !== String(rpOrderId)) {
          return res.json({
            success: false,
            message: "Invalid Razorpay order id for this order",
          });
        }
        const secret = process.env.RAZORPAY_SECRET;
        if (!secret) {
          return res.status(500).json({
            success: false,
            message: "Missing RAZORPAY_SECRET in env",
          });
        }
        const digest = crypto
          .createHmac("sha256", secret)
          .update(`${rpOrderId}|${rpPaymentId}`)
          .digest("hex");
        if (digest !== rpSignature) {
          await logPaymentEvent({
            gateway: "razorpay",
            direction: "internal",
            action: "signature_verify",
            status: "failed",
            orderId,
            customerId: user?._id,
            gatewayOrderId: rpOrderId,
            gatewayPaymentId: rpPaymentId,
            error: { message: "signature_mismatch" },
            ip: req.ip,
          });
          return res.json({
            success: false,
            message: "Razorpay signature verification failed",
          });
        }
      }
      //orderDetails.paymentGatewayStatus = type;
      //orderDetails.paymentGatewayResponse = result;
      orderPaymentDetails.paymentGatewayStatus = type;
      orderPaymentDetails.paymentGatewayResponse = result;
      if (type == "success") {
        var confirmedOrderStatus = await OrderStatus.findOne({ type: "confirmed" });
        orderDetails.orderStatus = confirmedOrderStatus;
        orderPaymentDetails.isPaymentAmountPaid = true;
        orderPaymentDetails.paymentPaidOn = new Date();
        orderPaymentDetails.gatewayTransactionId = result?.razorpay_payment_id;

        await fulfillOrderInventory(orderId, orderDetails.orderNumber);
        // Remove only purchased items from basket, keep remaining cart items
        const checkoutVariantIds = Array.isArray(orderPaymentDetails.checkoutVariantIds)
          ? orderPaymentDetails.checkoutVariantIds.map((x) => String(x))
          : [];
        if (checkoutVariantIds.length > 0) {
          const userBasket = await Basket.findOne({ customer_id: user._id }).lean();
          const remaining = (Array.isArray(userBasket?.products) ? userBasket.products : []).filter(
            (p) => !checkoutVariantIds.includes(String(p?.selectedVariant))
          );
          await buildBasketUtil(
            {
              products: remaining.map((p) => basketLineToBuildInput(p)),
              shipping_address: userBasket?.shipping_address || {},
              billing_address: userBasket?.billing_address || {},
              shipToDiffAddress: userBasket?.shipToDiffAddress || false,
              useWalletCredits: userBasket?.useWalletCredits || false,
              // The coupon was just consumed by this order — drop it from the basket
              // so the (now invalid) one-time coupon doesn't auto-reapply on the next checkout.
              couponCode: null,
              // Gift wrap & order note are also order-specific — reset for next checkout.
              giftWrap: false,
              note: "",
              paymentType: userBasket?.paymentType || "gateway",
            },
            user,
            { persist: true }
          );
        } else {
          await Basket.emptyBasket(user._id);
        }
        try {
          const payer = await Customer.findOne({ _id: user._id });
          if (payer) {
            await notifyCustomerCommunication(payer, {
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
        await placeOrderNotification(orderDetails, user, null)
        await recordCouponUsage(orderDetails);
        await logPaymentEvent({
          gateway: "razorpay",
          direction: "internal",
          action: "payment_success",
          status: "success",
          orderId: orderDetails._id,
          orderNumber: orderDetails.orderNumber,
          customerId: user?._id,
          gatewayOrderId: result?.razorpay_order_id || null,
          gatewayPaymentId: result?.razorpay_payment_id || null,
          response: { ok: true },
          ip: req.ip,
        });
        await orderDetails.save();
        await orderPaymentDetails.save();
        return res.json({
          success: true,
          result: orderDetails,
        });
      }
      else {
        try {
          const failedOrderStatus = await OrderStatus.findOne({ type: "failed" });
          if (failedOrderStatus) {
            orderDetails.orderStatus = failedOrderStatus;
          }
        } catch (e) {
          console.log("payment failed status update failed:", e?.message || e);
        }

        try {
          const payer = await Customer.findOne({ _id: user._id });
          if (payer) {
            await notifyCustomerCommunication(payer, {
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
          }
        } catch (e) {
          console.log("payment failed notify failed:", e?.message || e);
        }
        await orderDetails.save();
        await orderPaymentDetails.save();
        return res.json({
          success: false,
          message: "Payment Failed"
        });
      }
      // unreachable (handled above)
    }
    else {
      return res.json({
        success: false,
        message: "Payment Failed"
      })
    }
  }
  catch (error) {
    await logPaymentEvent({
      gateway: "razorpay",
      direction: "internal",
      action: "update_payment_response",
      status: "failed",
      orderId: req.body?.orderId || null,
      customerId: req.user?._id,
      error: { message: error?.message || String(error) },
      ip: req.ip,
    });
    return res.json({
      success: false,
      message: "Payment Failed"
    })
  }
}

/**
 * Mark a coupon as redeemed for the customer who placed this order. Idempotent
 * per (coupon, order). Called only after the order is confirmed/paid.
 */
const recordCouponUsage = async (orderDetails) => {
  try {
    if (!orderDetails) return;
    let couponId = orderDetails.couponId;
    const customerId = orderDetails.customer?._id || orderDetails.customer;
    const couponCode =
      typeof orderDetails.couponCode === "string" ? orderDetails.couponCode.trim() : "";
    if (!couponId && couponCode) {
      const couponDoc = await Coupons.findOne({
        couponCode: { $regex: new RegExp(`^${couponCode.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") },
      })
        .select("_id")
        .lean();
      couponId = couponDoc?._id || null;
    }
    if (!couponId || !customerId) return;
    const discountAmount = Number(orderDetails.couponDiscount ?? 0) || 0;
    await CouponUsage.findOneAndUpdate(
      { coupon: couponId, order: orderDetails._id },
      {
        $setOnInsert: {
          coupon: couponId,
          order: orderDetails._id,
          customer: customerId,
          couponCode,
          discountAmount,
          usedAt: new Date(),
        },
      },
      { upsert: true, new: true }
    );
  } catch (e) {
    console.log("recordCouponUsage failed:", e?.message || e);
  }
};

exports.recordCouponUsage = recordCouponUsage;

/**
 * Atomically claim the one-time order-placed notification slot for this order.
 * Returns true only for the first caller (payment callback, webhook, COD, etc.).
 */
async function tryAcquireOrderPlacedNotificationLock(orderId) {
  if (!orderId) return false;
  const claimed = await OrderPayment.findOneAndUpdate(
    {
      order: orderId,
      $or: [
        { orderPlacedNotificationSentAt: null },
        { orderPlacedNotificationSentAt: { $exists: false } },
      ],
    },
    { $set: { orderPlacedNotificationSentAt: new Date() } },
    { new: true },
  ).lean();
  return Boolean(claimed);
}

/** Reliable order-placed email (used by notifications + payment retry paths). */
async function sendOrderPlacedEmail(orderDetails, basketDetails = null) {
  const customerId = orderDetails?.customer?._id ?? orderDetails?.customer;
  if (!customerId) {
    console.log("sendOrderPlacedEmail: missing customer on order", orderDetails?.orderNumber);
    return false;
  }

  let commUser =
    orderDetails?.customer &&
    typeof orderDetails.customer === "object" &&
    orderDetails.customer.email
      ? orderDetails.customer
      : null;
  if (!commUser?.email) {
    commUser = await Customer.findById(customerId).select("name email").lean();
  }

  const recipientEmail =
    typeof commUser?.email === "string" ? commUser.email.trim() : "";
  if (!recipientEmail) {
    console.log("sendOrderPlacedEmail: no email on file for order", orderDetails?.orderNumber);
    return false;
  }

  let imagePayload = {
    productImage: null,
    productImageCid: null,
    attachments: undefined,
  };
  try {
    imagePayload = await attachOrderEmailProductImage(orderDetails, basketDetails);
  } catch (e) {
    console.log("sendOrderPlacedEmail: image attach failed:", e?.message || e);
  }

  const emailData = {
    name: commUser.name || "Customer",
    email: recipientEmail,
    orderId: orderDetails.orderNumber,
    orderDate: moment(orderDetails.createdAt || new Date()).format(
      "DD MMMM YYYY | hh:mm: A",
    ),
    orderTotal: orderDetails.finalPrice ?? orderDetails.payableAmount ?? 0,
    ...imagePayload,
    to: [recipientEmail],
  };

  await sendEmail("orderPlaced", emailData);
  console.log(
    "sendOrderPlacedEmail: sent",
    recipientEmail,
    "order",
    orderDetails.orderNumber,
    imagePayload.productImageCid ? "image=cid" : imagePayload.productImage ? "image=url" : "image=none",
  );
  return true;
}

exports.sendOrderPlacedEmail = sendOrderPlacedEmail;

const placeOrderNotification = async (orderDetails, userDetails, basketDetails = null) => {
  const orderId = orderDetails?._id;
  const acquired = await tryAcquireOrderPlacedNotificationLock(orderId);
  if (!acquired) {
    console.log(
      "placeOrderNotification: skipped (already sent)",
      orderDetails?.orderNumber,
    );
    return;
  }

  // Passport's req.user can be a minimal payload (missing emailVerified/email/etc).
  // Always load the full customer doc for communications.
  let payer = null;
  try {
    const id = orderDetails?.customer?._id || orderDetails?.customer;
    if (id) {
      payer = await Customer.findById(id)
        .select("name email emailVerified countryCode phone")
        .lean();
    }
  } catch {
    payer = null;
  }
  const commUser = payer || userDetails || {};

  // Save notification in DB (even if no fcmToken)
  try {
    const customerId =
      orderDetails?.customer?._id || orderDetails?.customer
        ? String(orderDetails.customer?._id || orderDetails.customer)
        : null;
    await createCustomerNotification({
      customerId,
      type: "order_placed",
      title: "Order placed",
      body: `Your order #${orderDetails.orderNumber} has been placed.`,
      data: { orderId: String(orderDetails._id), orderNumber: orderDetails.orderNumber },
      channel: "system",
    });
  } catch (e) {
    console.log("notification save failed:", e?.message || e);
  }

  // Order-placed email first (SMS/WhatsApp must not block confirmation email)
  try {
    await sendOrderPlacedEmail(orderDetails, basketDetails);
  } catch (e) {
    console.log("orderPlaced email failed:", e?.message || e);
  }

  //send sms (timeout so a slow provider cannot block checkout)
  try {
    await Promise.race([
      orderPlacedSmsAPI(commUser.countryCode, commUser.phone, orderDetails.orderNumber),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("orderPlaced SMS timeout")), 8000),
      ),
    ]);
  } catch (e) {
    console.log("orderPlaced sms failed:", e?.message || e);
  }

  //send whatsapp
  try {
    await orderPlacedWhatsappAPI(commUser.countryCode, commUser.phone, commUser.name, orderDetails.orderNumber);
  } catch (e) {
    console.log("orderPlaced whatsapp failed:", e?.message || e);
  }

  // Real-time FCM push fired by `createCustomerNotification` above.

  // Admin notify: order placed
  try {
    await notifyAdmins({
      type: "order_placed",
      title: "New order placed",
      body: `Order #${orderDetails.orderNumber} placed by ${commUser.name || "customer"}.`,
      data: { orderId: String(orderDetails._id), orderNumber: orderDetails.orderNumber },
      emailTemplate: "adminOrderPlaced",
      emailData: {
        orderId: orderDetails.orderNumber,
        customerName: commUser.name,
        customerEmail: commUser.email,
      },
    });
  } catch (e) {
    console.log("admin notify failed:", e?.message || e);
  }
}

exports.placeOrderNotification = placeOrderNotification;

exports.placeOrderOld = async (req, res) => {
  var user = req.user;
  try {
    var basketDetails = await Basket.findOne({ customer_id: user })
      .populate({
        path: "products",
        populate: ["selectedVariant"]
      })
    if (!basketDetails) {
      return res.status(400).json({
        success: false,
        message: "Please try again"
      })
    }
    let orderDetails;
    var pendingOrderStatus = await OrderStatus.findOne({ type: "pending" });
    if (basketDetails.order) {
      orderDetails = await Orders.findOne({ _id: basketDetails.order });
      orderDetails.total_price = basketDetails.total_price;
      orderDetails.paymentType = basketDetails.paymentType;
      orderDetails.shipToDiffAddress = basketDetails.shipToDiffAddress;
      await orderDetails.save();
    }
    else {
      orderDetails = await new Orders({
        customer: user,
        total_price: basketDetails.total_price,
        paymentType: basketDetails.paymentType,
        shipToDiffAddress: basketDetails.shipToDiffAddress,
        orderStatus: pendingOrderStatus
      }).save();
      await Basket.updateOne({
        customer_id: user
      }, {
        $set: {
          order: orderDetails
        },
      })
    }

    //add order addresses
    await OrderAddress.findOneAndUpdate(
      {
        order: orderDetails,
        type: "shipping"
      },
      { $set: basketDetails.shipping_address },
      {
        upsert: true,
        new: true
      }
    )
    /* await new OrderAddress({
      ...basketDetails.shipping_address,
      order: orderDetails,
      type:"shipping"
    }).save(); */
    await OrderAddress.findOneAndUpdate(
      {
        order: orderDetails,
        type: "billing"
      },
      { $set: basketDetails.billing_address },
      {
        upsert: true,
        new: true
      }
    )
    /* await new OrderAddress({
      ...basketDetails.billing_address,
      order: orderDetails,
      type:"billing"
    }).save(); */

    //add order product
    var basketProducts = basketDetails.products;
    await OrderProducts.deleteMany({
      order: orderDetails
    })
    for (const product of basketProducts) {
      await saveOrderProductFromBasketLine(product, orderDetails, priceDetailsForBasketLine);
    }

    if (basketDetails.paymentType == "cash") {
      var confirmedOrderStatus = await OrderStatus.findOne({ type: "confirmed" });
      orderDetails.orderStatus = confirmedOrderStatus;
      await orderDetails.save();
      /* await Basket.updateOne({
        customer_id: user
      },{
        $set: {
          products:[],
          total_price:0,
          
        },
        $unset:{
          order: 1,
          paymenyType: 1,
          billing_address: 1,
          shipping_address: 1
        }
      }) */
      await Basket.emptyBasket(user._id);
    }
    else if (basketDetails.paymentType == "gateway") {
      var razorpayOrder = await RazorpayController.createOrder(orderDetails.total_price, orderDetails._id);
      orderDetails.paymentGatewayOrderDetails = razorpayOrder;

      await orderDetails.save();
    }

    return res.json({
      success: true,
      result: orderDetails
    })
  }
  catch (error) {
    console.error(error)
    return res.status(400).json({
      success: false,
      message: "Please try again"
    })
  }

};
exports.placeOrder = async (req, res) => {
  var user = req.user;
  var userId = req.user._id;
  try {
    var basketDetails = await Basket.findOne({ customer_id: user })
      .populate({
        path: "products",
        populate: ["selectedVariant"]
      })
    if (!basketDetails) {

      return res.status(400).json({
        success: false,
        message: "Please try again"
      })
    }
    
    let orderDetails;
    var pendingOrderStatus = await OrderStatus.findOne({ type: "pending" });
    if (basketDetails.payableAmount == 0) {
      basketDetails.paymentType = null
    }
    /* if(basketDetails.order){
      orderDetails = await Orders.findOne({_id:basketDetails.order });
    }
    else{
      orderDetails =await new Orders({
        customer: user,
        total_price: basketDetails.total_price,
        orderStatus: pendingOrderStatus
      });
    } */

    // Support partial cart checkout: if req.body.selectedVariantIds provided, checkout only those
    const selectedVariantIds = Array.isArray(req.body?.selectedVariantIds)
      ? req.body.selectedVariantIds.map((x) => String(x))
      : [];
    const basketProductsAll = mergeCheckoutLineBindings(
      Array.isArray(basketDetails.products) ? basketDetails.products : [],
      req.body,
    );
    const checkoutBasketProducts =
      selectedVariantIds.length > 0
        ? basketProductsAll.filter((p) =>
            selectedVariantIds.includes(String(p.selectedVariant?._id || p.selectedVariant)),
          )
        : basketProductsAll;

    if (checkoutBasketProducts.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No items selected for checkout",
      });
    }

      const requestedPaymentType =
      typeof req.body?.paymentType === "string" && req.body.paymentType.trim()
        ? String(req.body.paymentType).trim().toLowerCase()
        : null;

    let resolvedCheckoutPaymentType;
    if (requestedPaymentType === "cash" || requestedPaymentType === "gateway") {
      // Hard override from client. Treat ALL lines as the requested paymentType.
      resolvedCheckoutPaymentType = requestedPaymentType;
    } else {
      const defaultBasketPt = basketDetails.paymentType || "gateway";
      const linePaymentTypes = checkoutBasketProducts.map((p) =>
        p.paymentType != null && String(p.paymentType).trim() !== ""
          ? String(p.paymentType).trim()
          : defaultBasketPt
      );
      const uniquePayTypes = [...new Set(linePaymentTypes)];
      if (uniquePayTypes.length > 1) {
        return res.status(400).json({
          success: false,
          message:
            "Selected items use different payment types (cash vs gateway). Checkout one payment type at a time.",
        });
      }
      resolvedCheckoutPaymentType = uniquePayTypes[0] || "gateway";
    }

    if (resolvedCheckoutPaymentType === "cash") {
      const settingDetails = await Settings.findOne({}).select("cashOnDelivery").lean();
      if (settingDetails?.cashOnDelivery === false) {
        return res.status(400).json({
          success: false,
          message: "Cash on delivery is not available at the moment",
        });
      }
    }

    // Build a fresh pricing snapshot for selected items (without overwriting user's basket)
    const checkoutBuild = await buildBasketUtil(
      {
        products: checkoutBasketProducts.map((p) => ({
          ...basketLineToBuildInput(p),
          paymentType: resolvedCheckoutPaymentType,
        })),
        shipping_address: basketDetails.shipping_address || {},
        billing_address: basketDetails.billing_address || {},
        shipToDiffAddress: basketDetails.shipToDiffAddress || false,
        useWalletCredits: basketDetails.useWalletCredits || false,
        couponCode: basketDetails.couponCode || null,
        giftWrapType: basketDetails.giftWrapType,
        giftWrap: basketDetails.giftWrap === true,
        note: basketDetails.note || "",
        paymentType: resolvedCheckoutPaymentType,
      },
      user,
      { persist: false }
    );
    if (!checkoutBuild.success) {
      return res.status(400).json({
        success: false,
        message: checkoutBuild.error || "Failed to build checkout basket",
        stockError: checkoutBuild.stockError === true,
      });
    }
    const checkoutBasket = checkoutBuild.basket;
    if (!Array.isArray(checkoutBasket.products) || checkoutBasket.products.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No items available for checkout",
      });
    }

    orderDetails = await new Orders({
      customer: user,
      total_price: basketDetails.total_price,
      orderStatus: pendingOrderStatus
    });
    orderDetails.shipToDiffAddress = checkoutBasket.shipToDiffAddress;
    orderDetails.paymentType = checkoutBasket.paymentType;
    orderDetails.listedPrice = checkoutBasket.listedPrice;
    orderDetails.price = checkoutBasket.price;
    orderDetails.couponDiscount = checkoutBasket.couponDiscount;
    orderDetails.couponCode = checkoutBasket.couponCode;
    orderDetails.couponId = basketDetails.couponId;
    orderDetails.giftWrap = checkoutBasket.giftWrap === true;
    orderDetails.giftWrapType = (checkoutBasket.giftWrapType || "").toString();
    orderDetails.giftWrapName = (checkoutBasket.giftWrapName || "").toString();
    orderDetails.giftWrapCharge = Number(checkoutBasket.giftWrapCharge ?? 0) || 0;
    orderDetails.note = (basketDetails.note || checkoutBasket.note || "").toString();
    orderDetails.shippingCharge = checkoutBasket.shippingCharge;
    //orderDetails.priceWithoutGst = basketDetails.priceWithoutGst;
    //orderDetails.gst = basketDetails.gst;
    orderDetails.walletCredits = checkoutBasket.walletCredits;
    orderDetails.finalPrice = checkoutBasket.finalPrice;
    orderDetails.payableAmount = checkoutBasket.payableAmount;


    var settingDetails = await Settings.findOne({}).populate("companyState");

    var companyStateCode = settingDetails?.companyState?.code;
    const finalPriceNum = Number(checkoutBasket?.finalPrice ?? 0) || 0;
    var gstAmount = Number(checkoutBasket?.gst ?? 0);
    if (!gstAmount && Array.isArray(checkoutBasket?.products)) {
      gstAmount = checkoutBasket.products.reduce(
        (sum, line) => sum + (Number(line?.gst) || 0),
        0
      );
    }
    gstAmount = Number(gstAmount.toFixed(2));
    var priceWithoutGst = Number(checkoutBasket?.priceWithoutGst ?? 0);
    if (!priceWithoutGst) {
      priceWithoutGst = Math.max(0, finalPriceNum - gstAmount);
    }
    priceWithoutGst = Number(priceWithoutGst.toFixed(2));
    var gstRate =
      priceWithoutGst > 0 ? Number(((gstAmount / priceWithoutGst) * 100).toFixed(2)) : 0;
    var shippingStateCode = checkoutBasket?.shipping_address?.state?.code;
    orderDetails.priceWithoutGst = priceWithoutGst;
    orderDetails.gst = gstAmount;
    orderDetails.gstRate = gstRate;
    if (companyStateCode == shippingStateCode) {
      orderDetails.igst = gstAmount;
      orderDetails.cgst = 0;
      orderDetails.sgst = 0;
    }
    else {
      orderDetails.igst = 0;
      orderDetails.cgst = (Number(gstAmount) / 2).toFixed(2);
      orderDetails.sgst = (Number(gstAmount) / 2).toFixed(2);
    }
    await orderDetails.save();
    await Basket.updateOne({
      customer_id: user
    }, {
      $set: {
        order: orderDetails
      },
    })
    //orderPaymentDetails
    var orderPaymentDetails = new OrderPayment({
      order: orderDetails._id,
      totalAmount: orderDetails.finalPrice,
      walletAmount: orderDetails.walletCredits,
      paymentType: checkoutBasket.paymentType,
      paymentAmount: orderDetails.payableAmount,
      checkoutVariantIds: checkoutBasket.products.map((p) => p.selectedVariant),
    })
    //add order addresses
    delete checkoutBasket.shipping_address?._id;
    delete checkoutBasket.billing_address?._id;
    await OrderAddress.findOneAndUpdate(
      {
        order: orderDetails,
        type: "shipping"
      },
      { $set: checkoutBasket.shipping_address },
      {
        upsert: true,
        new: true
      }
    )

    await OrderAddress.findOneAndUpdate(
      {
        order: orderDetails,
        type: "billing"
      },
      { $set: checkoutBasket.billing_address },
      {
        upsert: true,
        new: true
      }
    )

    //add order product
    var basketProducts = checkoutBasket.products;
    await OrderProducts.deleteMany({
      order: orderDetails
    })
    for (const product of basketProducts) {
      await saveOrderProductFromBasketLine(product, orderDetails, priceDetailsForBasketLine);
    }
    if (checkoutBasket.walletCredits) {
      var transactionType = await WalletTransactionType.findOne({ type: "orderdebit" });
      var walletTransaction = await WalletTransactions.debitAmount(userId, checkoutBasket.walletCredits, transactionType);
      if (walletTransaction) {
        //orderDetails.walletTransaction = walletTransaction;
        orderPaymentDetails.walletTransaction = walletTransaction;
      }

    }
    var orderId = orderDetails._id;
    var orderNumber = orderDetails.orderNumber;
    if (checkoutBasket.paymentType == "cash" || checkoutBasket.payableAmount == 0) {
      var confirmedOrderStatus = await OrderStatus.findOne({ type: "confirmed" });
      orderDetails.orderStatus = confirmedOrderStatus;
      await orderDetails.save();
      await orderPaymentDetails.save();

      await fulfillOrderInventory(orderId, orderDetails.orderNumber);

      // Remove purchased items only
      const checkoutVariantIds = orderPaymentDetails.checkoutVariantIds.map((x) => String(x));
      const userBasket = await Basket.findOne({ customer_id: user._id }).lean();
      const remaining = (Array.isArray(userBasket?.products) ? userBasket.products : []).filter(
        (p) => !checkoutVariantIds.includes(String(p?.selectedVariant))
      );
      await buildBasketUtil(
        {
          products: remaining.map((p) => basketLineToBuildInput(p)),
          shipping_address: userBasket?.shipping_address || {},
          billing_address: userBasket?.billing_address || {},
          shipToDiffAddress: userBasket?.shipToDiffAddress || false,
          useWalletCredits: userBasket?.useWalletCredits || false,
          couponCode: null,
          // Gift wrap & order note are order-specific — reset for next checkout.
          giftWrap: false,
          note: "",
          paymentType: userBasket?.paymentType || "gateway",
        },
        user,
        { persist: true }
      );
      await placeOrderNotification(orderDetails, user, checkoutBasket)
      await recordCouponUsage(orderDetails);
    }
    else if (checkoutBasket.paymentType == "gateway") {
      // Razorpay order create (PhonePe disabled for this flow)
      const razorpayOrder = await RazorpayController.createOrder(
        orderPaymentDetails.paymentAmount,
        String(orderPaymentDetails.order)
      );
      if (!razorpayOrder) {
        await logPaymentEvent({
          gateway: "razorpay",
          direction: "outbound",
          action: "create_order",
          status: "failed",
          orderId: orderDetails?._id,
          orderNumber: orderDetails?.orderNumber,
          customerId: user?._id,
          request: { amount: orderPaymentDetails.paymentAmount },
          error: { message: "create_order_failed" },
          ip: req.ip,
        });
        return res.status(500).json({
          success: false,
          message: "Failed to create Razorpay order",
        });
      }
      orderPaymentDetails.paymentGatewayOrderDetails = razorpayOrder;
      await logPaymentEvent({
        gateway: "razorpay",
        direction: "outbound",
        action: "create_order",
        status: "success",
        orderId: orderDetails?._id,
        orderNumber: orderDetails?.orderNumber,
        customerId: user?._id,
        gatewayOrderId: razorpayOrder?.id || null,
        request: { amount: orderPaymentDetails.paymentAmount },
        response: razorpayOrder,
        ip: req.ip,
      });

      await orderPaymentDetails.save();
      await orderDetails.save();
    }

    return res.json({
      success: true,
      result: orderPaymentDetails
    })
  }
  catch (error) {
    console.error(error)
    return res.status(500).json({
      success: false,
      message: error.message
    })
  }

};

exports.verifyPayment = async (req, res) => {
  var orderId = req.body.orderId;
  if (!orderId) {
    return res.json({
      success: false,
      message: "Invalid Order Id"
    })
  }
  var orderDetails = await Orders.findOne({ orderNumber: orderId }).populate("payment");
  if (orderDetails) {
    var status = orderDetails?.payment?.paymentGatewayStatus;
    var message = "Your payment is in pending state. We will update you once its completed";
    if (status == "success")
      message = "Order Placed Successfully";
    else if (status == "failed") {
      message = "Sorry Payment Failed."
    }
    return res.json({
      success: true,
      type: "order",
      error: status == "success" ? false : true,
      message: message,
      orderNumber: orderDetails.orderNumber
    })
  }

  var giftCardDetails = await GiftCard.findOne({ _id: orderId });
  if (giftCardDetails) {
    var status = giftCardDetails.paymentGatewayStatus;
    var message = "Your payment is in pending state. We will update you once its completed";
    if (status == "success")
      message = "Gift Code Generated Successfully";
    else if (status == "failed") {
      message = "Sorry Payment Failed."
    }
    return res.json({
      success: true,
      type: "giftcard",
      error: status == "success" ? false : true,
      message: message
    })
  }


  return res.json({
    success: false,
    message: "Some Error occurred. please try again after some time"
  })
}

// Buy Now / Buy Again: virtual checkout (does not overwrite full basket)
// POST /payment/buyNow (user-jwt)
// body: { selectedVariant, qty } OR { products: [{ selectedVariant, qty, inventoryBindingKey? }] }
exports.buyNow = async (req, res) => {
  const user = req.user;
  const userId = req.user?._id;
  try {
    const { selectedVariant, qty } = req.body || {};
    const inventoryBindingKey =
      typeof req.body?.inventoryBindingKey === "string" &&
      req.body.inventoryBindingKey.trim()
        ? req.body.inventoryBindingKey.trim()
        : "";
    const bodyProducts = Array.isArray(req.body?.products) ? req.body.products : [];
    let productsForBuild;
    if (bodyProducts.length > 0) {
      productsForBuild = bodyProducts
        .map((p) => {
          const vid = p?.selectedVariant != null ? String(p.selectedVariant).trim() : "";
          const lineQty = Number(p?.qty);
          if (!vid || !Number.isFinite(lineQty) || lineQty < 1) return null;
          const binding =
            typeof p?.inventoryBindingKey === "string" && p.inventoryBindingKey.trim()
              ? p.inventoryBindingKey.trim()
              : "";
          return {
            selectedVariant: vid,
            qty: lineQty,
            ...(binding ? { inventoryBindingKey: binding } : {}),
          };
        })
        .filter(Boolean);
      if (!productsForBuild.length) {
        return res.status(400).json({
          success: false,
          message: "products must include selectedVariant and qty",
        });
      }
    } else if (selectedVariant && qty) {
      productsForBuild = [
        {
          selectedVariant: String(selectedVariant),
          qty: Number(qty),
          ...(inventoryBindingKey ? { inventoryBindingKey } : {}),
        },
      ];
    } else {
      return res.status(400).json({
        success: false,
        message: "selectedVariant and qty are required",
      });
    }

    const existingBasket = await Basket.findOne({ customer_id: user }).lean();
    const shipping_address =
      req.body?.shipping_address || existingBasket?.shipping_address || {};
    const billing_address =
      req.body?.billing_address || existingBasket?.billing_address || {};
    const shipToDiffAddress =
      req.body?.shipToDiffAddress ??
      existingBasket?.shipToDiffAddress ??
      false;
    const useWalletCredits =
      req.body?.useWalletCredits ?? existingBasket?.useWalletCredits ?? false;
    const couponCode = req.body?.couponCode || null;
    const paymentType = req.body?.paymentType || "gateway";
    // For Buy-Now, honour the gift-wrap / note that the customer set on their
    // basket (the buy-now flow temporarily replaces basket products with a
    // single item, but the gift-wrap and note flags are kept on the basket).
    const giftWrapType =
      req.body?.giftWrapType !== undefined
        ? req.body.giftWrapType
        : existingBasket?.giftWrapType;
    const giftWrap =
      req.body?.giftWrap === true ||
      (giftWrapType && String(giftWrapType).trim() !== "") ||
      existingBasket?.giftWrap === true;
    const note =
      typeof req.body?.note === "string"
        ? req.body.note
        : typeof existingBasket?.note === "string"
          ? existingBasket.note
          : "";

    const build = await buildBasketUtil(
      {
        products: productsForBuild,
        shipping_address,
        billing_address,
        shipToDiffAddress,
        useWalletCredits,
        couponCode,
        giftWrapType,
        giftWrap,
        note,
        paymentType,
      },
      user,
      { persist: false }
    );

    if (!build.success) {
      return res.status(400).json({
        success: false,
        message: build.error || "Failed to build buy-now basket",
        stockError: build.stockError === true,
      });
    }

    const checkoutBasket = build.basket;
    const pendingOrderStatus = await OrderStatus.findOne({ type: "pending" });

    const orderDetails = new Orders({
      customer: user,
      total_price: 0,
      orderStatus: pendingOrderStatus,
      shipToDiffAddress: checkoutBasket.shipToDiffAddress,
      paymentType: checkoutBasket.paymentType,
      listedPrice: checkoutBasket.listedPrice,
      price: checkoutBasket.price,
      couponDiscount: checkoutBasket.couponDiscount,
      couponCode: checkoutBasket.couponCode,
      couponId: checkoutBasket.couponId || null,
      giftWrap: checkoutBasket.giftWrap === true,
      giftWrapType: (checkoutBasket.giftWrapType || "").toString(),
      giftWrapName: (checkoutBasket.giftWrapName || "").toString(),
      giftWrapCharge: Number(checkoutBasket.giftWrapCharge ?? 0) || 0,
      note: (note || checkoutBasket.note || "").toString(),
      shippingCharge: checkoutBasket.shippingCharge,
      walletCredits: checkoutBasket.walletCredits,
      finalPrice: checkoutBasket.finalPrice,
      payableAmount: checkoutBasket.payableAmount,
    });

    // GST snapshot (same logic as placeOrder)
    const settingDetails = await Settings.findOne({}).populate("companyState");
    const companyStateCode = settingDetails?.companyState?.code;
    const finalPriceNum = Number(checkoutBasket?.finalPrice ?? 0) || 0;
    let gstAmountNum = Number(checkoutBasket?.gst ?? 0);
    if (!gstAmountNum && Array.isArray(checkoutBasket?.products)) {
      gstAmountNum = checkoutBasket.products.reduce(
        (sum, line) => sum + (Number(line?.gst) || 0),
        0
      );
    }
    const gstAmount = Number(gstAmountNum.toFixed(2));
    let priceWithoutGstNum = Number(checkoutBasket?.priceWithoutGst ?? 0);
    if (!priceWithoutGstNum) {
      priceWithoutGstNum = Math.max(0, finalPriceNum - gstAmount);
    }
    priceWithoutGstNum = Number(priceWithoutGstNum.toFixed(2));
    const gstRate =
      priceWithoutGstNum > 0
        ? Number(((gstAmount / priceWithoutGstNum) * 100).toFixed(2))
        : 0;
    const shippingStateCode = checkoutBasket?.shipping_address?.state?.code;
    orderDetails.priceWithoutGst = priceWithoutGstNum;
    orderDetails.gst = gstAmount;
    orderDetails.gstRate = gstRate;
    if (companyStateCode == shippingStateCode) {
      orderDetails.igst = gstAmount;
      orderDetails.cgst = 0;
      orderDetails.sgst = 0;
    } else {
      orderDetails.igst = 0;
      orderDetails.cgst = (Number(gstAmount) / 2).toFixed(2);
      orderDetails.sgst = (Number(gstAmount) / 2).toFixed(2);
    }
    await orderDetails.save();

    let orderPaymentDetails = await new OrderPayment({
      order: orderDetails._id,
      totalAmount: orderDetails.finalPrice,
      walletAmount: orderDetails.walletCredits,
      paymentType: checkoutBasket.paymentType,
      paymentAmount: orderDetails.payableAmount,
      checkoutVariantIds: checkoutBasket.products.map((p) => p.selectedVariant),
    }).save();

    // Addresses
    delete checkoutBasket.shipping_address?._id;
    delete checkoutBasket.billing_address?._id;
    await OrderAddress.findOneAndUpdate(
      { order: orderDetails, type: "shipping" },
      { $set: checkoutBasket.shipping_address },
      { upsert: true, new: true }
    );
    await OrderAddress.findOneAndUpdate(
      { order: orderDetails, type: "billing" },
      { $set: checkoutBasket.billing_address },
      { upsert: true, new: true }
    );

    // Order products
    await OrderProducts.deleteMany({ order: orderDetails });
    for (const product of checkoutBasket.products) {
      await saveOrderProductFromBasketLine(product, orderDetails, priceDetailsForBasketLine);
    }

    // Wallet debit if used
    if (checkoutBasket.walletCredits) {
      const transactionType = await WalletTransactionType.findOne({ type: "orderdebit" });
      const walletTransaction = await WalletTransactions.debitAmount(
        userId,
        checkoutBasket.walletCredits,
        transactionType
      );
      if (walletTransaction) {
        orderPaymentDetails.walletTransaction = walletTransaction;
        await orderPaymentDetails.save();
      }
    }

    if (checkoutBasket.paymentType === "cash" || checkoutBasket.payableAmount == 0) {
      // Confirm immediately (COD / fully wallet paid) — same side-effects as placeOrder cash path
      const confirmedOrderStatus = await OrderStatus.findOne({ type: "confirmed" });
      orderDetails.orderStatus = confirmedOrderStatus;
      await orderDetails.save();
      orderPaymentDetails.isPaymentAmountPaid = true;
      orderPaymentDetails.paymentPaidOn = new Date();
      orderPaymentDetails.paymentGatewayStatus = "success";
      await orderPaymentDetails.save();

      const orderId = orderDetails._id;
      await fulfillOrderInventory(orderId, orderDetails.orderNumber);

      const checkoutVariantIds = (orderPaymentDetails.checkoutVariantIds || []).map((x) =>
        String(x)
      );
      if (checkoutVariantIds.length > 0) {
        const userBasket = await Basket.findOne({ customer_id: user._id }).lean();
        const remaining = (Array.isArray(userBasket?.products) ? userBasket.products : []).filter(
          (p) => !checkoutVariantIds.includes(String(p?.selectedVariant))
        );
        await buildBasketUtil(
          {
            products: remaining.map((p) => basketLineToBuildInput(p)),
            shipping_address: userBasket?.shipping_address || {},
            billing_address: userBasket?.billing_address || {},
            shipToDiffAddress: userBasket?.shipToDiffAddress || false,
            useWalletCredits: userBasket?.useWalletCredits || false,
            couponCode: null,
            giftWrap: false,
            note: "",
            paymentType: userBasket?.paymentType || "gateway",
          },
          user,
          { persist: true }
        );
      }

      await placeOrderNotification(orderDetails, user, checkoutBasket);
      await recordCouponUsage(orderDetails);
      return res.json({ success: true, result: orderPaymentDetails });
    }

    // Razorpay order create
    const razorpayOrder = await RazorpayController.createOrder(
      orderPaymentDetails.paymentAmount,
      String(orderPaymentDetails.order)
    );
    if (!razorpayOrder) {
      await logPaymentEvent({
        gateway: "razorpay",
        direction: "outbound",
        action: "create_order",
        status: "failed",
        orderId: orderDetails?._id,
        orderNumber: orderDetails?.orderNumber,
        customerId: user?._id,
        request: { amount: orderPaymentDetails.paymentAmount },
        error: { message: "create_order_failed" },
        ip: req.ip,
      });
      return res.status(500).json({ success: false, message: "Failed to create Razorpay order" });
    }
    orderPaymentDetails.paymentGatewayOrderDetails = razorpayOrder;
    await orderPaymentDetails.save();
    await logPaymentEvent({
      gateway: "razorpay",
      direction: "outbound",
      action: "create_order",
      status: "success",
      orderId: orderDetails?._id,
      orderNumber: orderDetails?.orderNumber,
      customerId: user?._id,
      gatewayOrderId: razorpayOrder?.id || null,
      request: { amount: orderPaymentDetails.paymentAmount },
      response: razorpayOrder,
      ip: req.ip,
    });

    return res.json({ success: true, result: orderPaymentDetails });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: error?.message || "Please try again",
    });
  }
};

// Retry Razorpay payment for an existing pending/unpaid order
// POST /payment/razorpay/retry  (user-jwt)
// body: { orderId: "<mongo order _id>" }
exports.razorpayRetryPayment = async (req, res) => {
  const user = req.user;
  try {
    const { orderId } = req.body || {};
    if (!orderId) {
      return res.status(400).json({
        success: false,
        message: "orderId is required",
      });
    }

    const orderDetails = await Orders.findOne({
      _id: orderId,
      customer: user,
    }).populate("payment");

    if (!orderDetails) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    // If already paid, no retry needed
    if (orderDetails?.payment?.isPaymentAmountPaid === true) {
      return res.status(400).json({
        success: false,
        message: "Payment already completed for this order",
      });
    }

    // Only allow retry for gateway payments with amount > 0
    const payable = Number(orderDetails?.payableAmount ?? 0) || 0;
    if (payable <= 0) {
      return res.status(400).json({
        success: false,
        message: "This order has no payable amount",
      });
    }
    if (String(orderDetails?.paymentType || "") !== "gateway") {
      return res.status(400).json({
        success: false,
        message: "Retry is only available for gateway payments",
      });
    }

    // Ensure an OrderPayment exists
    let orderPaymentDetails = await OrderPayment.findOne({ order: orderDetails._id });
    if (!orderPaymentDetails) {
      orderPaymentDetails = await new OrderPayment({
        order: orderDetails._id,
        totalAmount: orderDetails.finalPrice,
        walletAmount: orderDetails.walletCredits,
        paymentType: orderDetails.paymentType,
        paymentAmount: orderDetails.payableAmount,
      }).save();
    }

    if (orderPaymentDetails.isPaymentAmountPaid === true) {
      return res.status(400).json({
        success: false,
        message: "Payment already completed for this order",
      });
    }

    const razorpayOrder = await RazorpayController.createOrder(
      orderPaymentDetails.paymentAmount,
      String(orderPaymentDetails.order)
    );
    if (!razorpayOrder) {
      await logPaymentEvent({
        gateway: "razorpay",
        direction: "outbound",
        action: "retry_create_order",
        status: "failed",
        orderId: orderDetails?._id,
        orderNumber: orderDetails?.orderNumber,
        customerId: user?._id,
        request: { amount: orderPaymentDetails.paymentAmount },
        error: { message: "create_order_failed" },
        ip: req.ip,
      });
      return res.status(500).json({
        success: false,
        message: "Failed to create Razorpay order",
      });
    }

    orderPaymentDetails.paymentGatewayOrderDetails = razorpayOrder;
    orderPaymentDetails.paymentGatewayStatus = "pending";
    orderPaymentDetails.paymentGatewayResponse = {};
    await orderPaymentDetails.save();
    await logPaymentEvent({
      gateway: "razorpay",
      direction: "outbound",
      action: "retry_create_order",
      status: "success",
      orderId: orderDetails?._id,
      orderNumber: orderDetails?.orderNumber,
      customerId: user?._id,
      gatewayOrderId: razorpayOrder?.id || null,
      request: { amount: orderPaymentDetails.paymentAmount },
      response: razorpayOrder,
      ip: req.ip,
    });

    return res.json({
      success: true,
      result: orderPaymentDetails,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: error?.message || "Please try again",
    });
  }
};

export default exports;

