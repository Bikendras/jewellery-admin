import moment from "moment";

import Basket from "../models/basket.model.js";
import Customer from "../models/customer.model.js";
import Coupons from "../models/coupons.model.js";
import ProductVariants from "../models/productVariants.model.js";

import CartReminderLog from "../models/cartReminderLog.model.js";

import emailController from "./email.js";
import { createCustomerNotification } from "../utils/notificationService.js";
import productPrice from "../utils/productPrice.js";

const { sendEmail } = emailController;
// Real-time FCM push is centralised inside `createCustomerNotification`.
const { getPriceDetails } = productPrice;

const exports = {};

function num(v) {
  const n = typeof v === "number" ? v : Number(String(v || "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function envInt(name, fallback) {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : fallback;
}

function getCartUrl() {
  const base = (process.env.WEB_URL || "").replace(/\/$/, "");
  return base ? `${base}/cart` : "";
}

async function alreadySent(customerId, type, key) {
  const row = await CartReminderLog.findOne({ customerId, type, key })
    .select("_id")
    .lean();
  return Boolean(row?._id);
}

async function markSent(customerId, basketId, type, key, meta = {}) {
  try {
    await new CartReminderLog({
      customerId,
      basketId,
      type,
      key,
      meta,
      sentAt: new Date(),
    }).save();
  } catch (e) {
    // Ignore duplicate insert race
  }
}

async function notifyCustomer(customer, basket, notif) {
  const { type, title, body, data = {}, emailTemplate = null, emailData = null } = notif;

  // DB notification (always)
  try {
    await createCustomerNotification({
      customerId: customer._id,
      type,
      title,
      body,
      data,
      channel: "system",
    });
  } catch {}

  // Email (only if verified)
  if (emailTemplate && customer.emailVerified && customer.email) {
    try {
      await sendEmail(emailTemplate, {
        name: customer.name,
        email: customer.email,
        to: [customer.email],
        ...(emailData || {}),
      });
    } catch {}
  }

  // Real-time FCM push is fired automatically by `createCustomerNotification` above.
}

function basketItemsForEmail(basket) {
  const items = Array.isArray(basket?.products) ? basket.products : [];
  return items.map((p) => ({
    title: p?.title || "",
    qty: Number(p?.qty || 0) || 0,
    img: p?.img || "",
    seo: p?.seo || "",
    offerPrice: num(p?.offerPrice || p?.total || 0),
  }));
}

function computeCouponDiscountAmount(basket, coupon, customerId) {
  // mirror core logic (without mutating basket)
  if (!coupon) return 0;

  const now = moment();
  const start = moment(coupon.couponValidity?.[0]).startOf("day");
  const end = moment(coupon.couponValidity?.[1]).endOf("day");
  if (!start.isValid() || !end.isValid() || now.isBefore(start) || now.isAfter(end)) return 0;

  if (coupon.couponType === "user") {
    const ok = Array.isArray(coupon.applicableOnUsers)
      ? coupon.applicableOnUsers.map(String).includes(String(customerId))
      : false;
    if (!ok) return 0;
  }

  const products = Array.isArray(basket?.products) ? basket.products : [];
  let applicableCartValue = num(basket?.finalPrice || 0);
  if (coupon.couponType === "category") {
    const allowed = new Set((coupon.applicableOnCategories || []).map(String));
    applicableCartValue = products
      .filter((p) => allowed.has(String(p?.category)))
      .reduce((acc, p) => acc + num(p?.total || 0) * num(p?.qty || 0), 0);
  } else if (coupon.couponType === "product") {
    applicableCartValue = products
      .filter((p) => Coupons.lineMatchesProductCoupon(p, coupon))
      .reduce((acc, p) => acc + num(p?.total || 0) * num(p?.qty || 0), 0);
  }

  if (coupon.minCartValue && num(coupon.minCartValue) > applicableCartValue) return 0;

  let discountAmount = 0;
  if (coupon.offerType === "fixed") discountAmount = num(coupon.offerValue);
  else if (coupon.offerType === "percent") {
    const raw = (applicableCartValue * num(coupon.offerValue)) / 100;
    discountAmount = coupon.maxDiscount ? Math.min(num(coupon.maxDiscount), raw) : raw;
  }

  if (!Number.isFinite(discountAmount) || discountAmount <= 0) return 0;
  return Math.max(0, Math.floor(discountAmount));
}

async function findBestCouponForBasket(basket, customerId) {
  const now = moment().toDate();
  const q = {
    "couponValidity.0": { $lte: now },
    "couponValidity.1": { $gte: now },
    $or: [{ couponType: { $ne: "user" } }, { applicableOnUsers: { $eq: customerId } }],
  };
  const coupons = await Coupons.find(q).lean();
  let best = null;
  let bestAmt = 0;
  for (const c of coupons) {
    const amt = computeCouponDiscountAmount(basket, c, customerId);
    if (amt > bestAmt) {
      bestAmt = amt;
      best = c;
    }
  }
  return best ? { coupon: best, discountAmount: bestAmt } : null;
}

async function computePriceDropAndOfferExpiry(basket) {
  const items = Array.isArray(basket?.products) ? basket.products : [];
  const variantIds = [...new Set(items.map((p) => String(p?.selectedVariant)).filter(Boolean))];
  if (variantIds.length === 0) return { priceDrops: [], offerExpiries: [], variantById: {} };

  const variants = await ProductVariants.find({ _id: { $in: variantIds } })
    .select("_id product quantity finalPrice price discount")
    .lean();
  const variantById = Object.fromEntries(variants.map((v) => [String(v._id), v]));

  const priceDrops = [];
  const offerExpiries = [];

  for (const p of items) {
    const vid = String(p?.selectedVariant || "");
    const v = variantById[vid];
    if (!v) continue;
    const { priceDetails, offerDetails } = await getPriceDetails(v);
    const currentOffer = num(priceDetails?.offerPrice);
    const oldOffer = num(p?.offerPrice || p?.total);
    if (currentOffer > 0 && oldOffer > 0 && currentOffer + 0.01 < oldOffer) {
      priceDrops.push({
        variantId: vid,
        title: p?.title || "",
        oldOffer,
        newOffer: currentOffer,
      });
    }
    const offerEnd = offerDetails?.period?.[1];
    if (offerEnd) {
      const end = moment(offerEnd);
      if (end.isValid()) {
        offerExpiries.push({
          variantId: vid,
          title: p?.title || "",
          endsAt: end.toDate(),
        });
      }
    }
  }

  return { priceDrops, offerExpiries, variantById };
}

exports.runCartReminders = async () => {
  const ABANDONED_MINUTES = envInt("CART_ABANDONED_MINUTES", 1);
  const STILL_MINUTES = envInt("CART_STILL_IN_CART_MINUTES", 24 * 60);
  const LOW_STOCK_THRESHOLD = envInt("CART_LOW_STOCK_THRESHOLD", 5);
  const EXPIRY_HOURS = envInt("CART_EXPIRY_REMINDER_HOURS", 6);
  const MAX_PER_BASKET = envInt("CART_MAX_REMINDERS_PER_RUN_PER_BASKET", 3);

  const now = moment();

  const baskets = await Basket.find({
    customer_id: { $ne: null },
    "products.0": { $exists: true },
  })
    .select("customer_id products couponCode couponId finalPrice updatedAt createdAt")
    .lean();

  const customerIds = [...new Set(baskets.map((b) => String(b.customer_id)).filter(Boolean))];
  const customers = await Customer.find({ _id: { $in: customerIds } })
    .select("_id name email emailVerified fcmToken isActive isAccountDeleted")
    .lean();
  const customerById = Object.fromEntries(customers.map((c) => [String(c._id), c]));

  let sent = 0;
  const cartUrl = getCartUrl();

  for (const basket of baskets) {
    let sentForBasket = 0;
    const customer = customerById[String(basket.customer_id)];
    if (!customer) continue;
    if (customer.isAccountDeleted) continue;
    if (customer.isActive === false) continue;

    const minutesSinceUpdate = now.diff(moment(basket.updatedAt || basket.createdAt), "minutes");

    // Compute variant-derived signals in one pass
    const { priceDrops, offerExpiries, variantById } = await computePriceDropAndOfferExpiry(basket);

    // 6) Final Reminder Before Offer/Coupon Expiry
    // Coupon expiry (if a coupon is on cart)
    if (basket.couponCode) {
      const coupon = basket.couponId
        ? await Coupons.findById(basket.couponId).lean()
        : await Coupons.findOne({
            couponCode: { $regex: new RegExp(`^${String(basket.couponCode).trim()}$`, "i") },
          }).lean();
      const end = moment(coupon?.couponValidity?.[1]);
      if (end.isValid()) {
        const hoursLeft = end.diff(now, "hours", true);
        if (hoursLeft > 0 && hoursLeft <= EXPIRY_HOURS) {
          const key = `coupon:${basket.couponCode}:end:${end.toISOString()}`;
          const wasSent = await alreadySent(customer._id, "cart_coupon_expiry", key);
          if (!wasSent) {
            await notifyCustomer(customer, basket, {
              type: "cart_coupon_expiry",
              title: "Coupon expiring soon",
              body: `Your coupon ${basket.couponCode} expires soon. Complete your purchase now.`,
              data: { couponCode: basket.couponCode },
              emailTemplate: "cartCouponExpiry",
              emailData: {
                couponCode: basket.couponCode,
                expiresAt: end.format("DD MMM YYYY, hh:mm A"),
                cartUrl,
                items: basketItemsForEmail(basket),
              },
            });
            await markSent(customer._id, basket._id, "cart_coupon_expiry", key, {
              couponCode: basket.couponCode,
              couponId: coupon?._id ? String(coupon._id) : "",
              expiresAt: end.toISOString(),
            });
            sent++;
            sentForBasket++;
            if (sentForBasket >= MAX_PER_BASKET) continue;
          }
        }
      }
    }

    // Offer expiry per cart item
    const expiringOffers = offerExpiries
      .map((o) => ({ ...o, hoursLeft: moment(o.endsAt).diff(now, "hours", true) }))
      .filter((o) => o.hoursLeft > 0 && o.hoursLeft <= EXPIRY_HOURS)
      .sort((a, b) => a.hoursLeft - b.hoursLeft);
    if (expiringOffers.length > 0) {
      const top = expiringOffers[0];
      const key = `offer:${top.variantId}:end:${moment(top.endsAt).toISOString()}`;
      const wasSent = await alreadySent(customer._id, "cart_offer_expiry", key);
      if (!wasSent) {
        await notifyCustomer(customer, basket, {
          type: "cart_offer_expiry",
          title: "Offer ending soon",
          body: `Offer on “${top.title || "an item"}” ends soon. Complete your purchase now.`,
          data: { variantId: top.variantId },
          emailTemplate: "cartOfferExpiry",
          emailData: {
            title: top.title || "",
            expiresAt: moment(top.endsAt).format("DD MMM YYYY, hh:mm A"),
            cartUrl,
            items: basketItemsForEmail(basket),
          },
        });
        await markSent(customer._id, basket._id, "cart_offer_expiry", key, {
          variantId: top.variantId,
          expiresAt: moment(top.endsAt).toISOString(),
        });
        sent++;
        sentForBasket++;
        if (sentForBasket >= MAX_PER_BASKET) continue;
      }
    }

    // 4) Low Stock Alert for Cart Items
    const lowStock = (Array.isArray(basket.products) ? basket.products : [])
      .map((p) => {
        const vid = String(p?.selectedVariant || "");
        const v = variantById[vid];
        return {
          variantId: vid,
          title: p?.title || "",
          qtyLeft: Number(v?.quantity ?? 0) || 0,
        };
      })
      .filter((x) => x.variantId && x.qtyLeft > 0 && x.qtyLeft <= LOW_STOCK_THRESHOLD)
      .sort((a, b) => a.qtyLeft - b.qtyLeft);

    if (lowStock.length > 0) {
      const top = lowStock[0];
      const key = `variant:${top.variantId}:stock:${top.qtyLeft}`;
      const wasSent = await alreadySent(customer._id, "cart_low_stock", key);
      if (!wasSent) {
        await notifyCustomer(customer, basket, {
          type: "cart_low_stock",
          title: "Low stock alert",
          body: `Only ${top.qtyLeft} left for “${top.title || "an item"}”. Order soon.`,
          data: { variantId: top.variantId, qtyLeft: String(top.qtyLeft) },
          emailTemplate: "cartLowStock",
          emailData: {
            title: top.title || "",
            qtyLeft: top.qtyLeft,
            cartUrl,
            items: basketItemsForEmail(basket),
          },
        });
        await markSent(customer._id, basket._id, "cart_low_stock", key, {
          variantId: top.variantId,
          qtyLeft: top.qtyLeft,
        });
        sent++;
        sentForBasket++;
        if (sentForBasket >= MAX_PER_BASKET) continue;
      }
    }

    // 3) Price Drop Alert for Cart Items
    if (priceDrops.length > 0) {
      const top = priceDrops.sort((a, b) => (b.oldOffer - b.newOffer) - (a.oldOffer - a.newOffer))[0];
      const key = `variant:${top.variantId}:price:${top.newOffer}`;
      const wasSent = await alreadySent(customer._id, "cart_price_drop", key);
      if (!wasSent) {
        await notifyCustomer(customer, basket, {
          type: "cart_price_drop",
          title: "Price dropped",
          body: `Price dropped for “${top.title || "an item"}”. Check your cart.`,
          data: { variantId: top.variantId },
          emailTemplate: "cartPriceDrop",
          emailData: {
            title: top.title || "",
            oldPrice: top.oldOffer,
            newPrice: top.newOffer,
            cartUrl,
            items: basketItemsForEmail(basket),
          },
        });
        await markSent(customer._id, basket._id, "cart_price_drop", key, {
          variantId: top.variantId,
          oldOffer: top.oldOffer,
          newOffer: top.newOffer,
        });
        sent++;
        sentForBasket++;
        if (sentForBasket >= MAX_PER_BASKET) continue;
      }
    }

    // 1) Cart Abandoned (no checkout after defined time)
    if (minutesSinceUpdate >= ABANDONED_MINUTES && minutesSinceUpdate < STILL_MINUTES) {
      const key = `abandoned:basket:${String(basket._id)}`;
      const wasSent = await alreadySent(customer._id, "cart_abandoned", key);
      if (!wasSent) {
        await notifyCustomer(customer, basket, {
          type: "cart_abandoned",
          title: "Complete your checkout",
          body: "You left items in your cart. Complete your checkout before they sell out.",
          data: {},
          emailTemplate: "cartAbandoned",
          emailData: {
            cartUrl,
            items: basketItemsForEmail(basket),
          },
        });
        await markSent(customer._id, basket._id, "cart_abandoned", key, {
          minutesSinceUpdate,
        });
        sent++;
        sentForBasket++;
        if (sentForBasket >= MAX_PER_BASKET) continue;
      }
    }

    // 2) Items Still in Cart Reminder
    if (minutesSinceUpdate >= STILL_MINUTES) {
      const key = `still:basket:${String(basket._id)}`;
      const wasSent = await alreadySent(customer._id, "cart_still_in_cart", key);
      if (!wasSent) {
        await notifyCustomer(customer, basket, {
          type: "cart_still_in_cart",
          title: "Items still in your cart",
          body: "Your cart is waiting. Checkout now to complete your purchase.",
          data: {},
          emailTemplate: "cartStillInCart",
          emailData: {
            cartUrl,
            items: basketItemsForEmail(basket),
          },
        });
        await markSent(customer._id, basket._id, "cart_still_in_cart", key, {
          minutesSinceUpdate,
        });
        sent++;
        sentForBasket++;
        if (sentForBasket >= MAX_PER_BASKET) continue;
      }
    }

    // 5) Eligible Coupon Suggestion for Current Cart (only if no coupon already applied)
    if (!basket.couponCode && num(basket.finalPrice) > 0) {
      const best = await findBestCouponForBasket(basket, customer._id);
      if (best?.coupon && best.discountAmount > 0) {
        const code = best.coupon.couponCode;
        const key = `couponSuggest:${code}:basket:${String(basket._id)}`;
        const wasSent = await alreadySent(customer._id, "cart_coupon_suggestion", key);
        if (!wasSent) {
          await notifyCustomer(customer, basket, {
            type: "cart_coupon_suggestion",
            title: "Coupon available",
            body: `Apply ${code} to save ₹${best.discountAmount} on your cart.`,
            data: { couponCode: code },
            emailTemplate: "cartCouponSuggestion",
            emailData: {
              couponCode: code,
              discountAmount: best.discountAmount,
              validTill: moment(best.coupon.couponValidity?.[1]).isValid()
                ? moment(best.coupon.couponValidity?.[1]).format("DD MMM YYYY")
                : "",
              cartUrl,
              items: basketItemsForEmail(basket),
            },
          });
          await markSent(customer._id, basket._id, "cart_coupon_suggestion", key, {
            couponCode: code,
            discountAmount: best.discountAmount,
          });
          sent++;
        }
      }
    }
  }

  return { ok: true, sent };
};

exports.runCartRemindersController = async (req, res) => {
  try {
    const token = process.env.CRON_TOKEN;
    if (token) {
      const got = String(req.query?.token || "");
      if (!got || got !== token) {
        return res.status(403).json({ ok: false, message: "Forbidden" });
      }
    }
    const result = await exports.runCartReminders();
    return res.json(result);
  } catch (e) {
    return res.status(500).json({ ok: false, message: e?.message || String(e) });
  }
};

export default exports;

