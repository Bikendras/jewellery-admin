import Basket from "../models/basket.model.js";
import Customers from "../models/customer.model.js";
import Coupons from "../models/coupons.model.js";
import ProductVariants from "../models/productVariants.model.js";
import iThinkLogisticsController from "../controllers/iThinkLogistics.js";
import productPrice from "./productPrice.js";
import { resolveVariantUnitTax } from "./taxCalculation.js";
import Settings from "../models/settings.model.js";
import {
  getAvailableQtyForBinding,
  parseBindingKey,
  resolveInventoryBindingLabel,
} from "./metalComponentStock.js";
import { resolveImageForBinding } from "./orderLineImage.js";
import { resolveGiftWrap } from "../constants/giftWrapOptions.js";

const { getPriceDetails, getMetalRowPriceDetails } = productPrice;
const IthinkLogistics = iThinkLogisticsController;

export { GIFT_WRAP_CHARGE } from "../constants/giftWrapOptions.js";

function resolveCategoryId(productDoc) {
  const raw = productDoc?.categories_id ?? productDoc?.category ?? null;
  if (raw == null) return null;
  if (typeof raw === "object" && raw._id != null) return raw._id;
  return raw;
}

function toBasketNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function variantComboDisplayLabel(variant) {
  const combo = variant?.variantCombination;
  if (!Array.isArray(combo) || combo.length === 0) return "";
  return combo
    .map((o) => {
      if (!o || typeof o !== "object") return "";
      const mn = o.variant?.name || "";
      const on = o.name || o.value || "";
      return mn ? `${mn}: ${on}` : on;
    })
    .filter(Boolean)
    .join(" · ");
}

export async function resolveLineFinishLabel(variant, bindingKey) {
  if (bindingKey) {
    const fromBinding = await resolveInventoryBindingLabel(bindingKey);
    if (fromBinding) return fromBinding;
  }
  return variantComboDisplayLabel(variant);
}

/** Only schema-defined basket line fields — strips offerDetails, discountType, etc. */
export function sanitizeBasketProductLine(line, productDoc) {
  const category = resolveCategoryId(productDoc);
  const out = {
    product_id: line.product_id,
    selectedVariant: line.selectedVariant,
    qty: Math.max(1, Math.floor(toBasketNumber(line.qty, 1))),
    seo: String(line.seo || ""),
    listedPrice: toBasketNumber(line.listedPrice),
    price: toBasketNumber(line.price),
    offerPrice: toBasketNumber(line.offerPrice),
    discount: toBasketNumber(line.discount),
    total: toBasketNumber(line.total),
    gst: toBasketNumber(line.gst),
    taxName: line.taxName != null ? String(line.taxName) : undefined,
    taxValue: line.taxValue != null ? toBasketNumber(line.taxValue) : undefined,
    taxValueType: line.taxValueType != null ? String(line.taxValueType) : undefined,
  };
  if (line.img != null && String(line.img).trim()) out.img = String(line.img);
  if (line.title != null && String(line.title).trim()) out.title = String(line.title);
  if (category != null) out.category = category;
  if (line.inventoryBindingKey != null && String(line.inventoryBindingKey).trim()) {
    out.inventoryBindingKey = String(line.inventoryBindingKey).trim();
  }
  if (line.finishLabel != null && String(line.finishLabel).trim()) {
    out.finishLabel = String(line.finishLabel).trim();
  }
  if (line.paymentType != null && String(line.paymentType).trim()) {
    out.paymentType = String(line.paymentType).trim();
  }
  return out;
}

function sanitizeBasketForPersist(basket, variantById) {
  const src = basket && typeof basket === "object" ? basket : {};
  const out = {};
  for (const [key, value] of Object.entries(src)) {
    if (key === "products") continue;
    out[key] = value;
  }
  out.products = (Array.isArray(src.products) ? src.products : []).map((line) => {
    const variant = variantById?.get(String(line?.selectedVariant));
    const productDoc = variant?.product;
    return sanitizeBasketProductLine(line, productDoc);
  });
  out.listedPrice = toBasketNumber(out.listedPrice);
  out.price = toBasketNumber(out.price);
  out.couponDiscount = toBasketNumber(out.couponDiscount);
  out.shippingCharge = toBasketNumber(out.shippingCharge);
  out.priceWithoutGst = toBasketNumber(out.priceWithoutGst);
  out.gst = toBasketNumber(out.gst);
  out.walletCredits = toBasketNumber(out.walletCredits);
  out.finalPrice = toBasketNumber(out.finalPrice);
  out.payableAmount = toBasketNumber(out.payableAmount);
  out.giftWrapCharge = toBasketNumber(out.giftWrapCharge);
  return out;
}

export function basketLineToBuildInput(p) {
  const selectedVariant = String(p?.selectedVariant?._id || p?.selectedVariant || "");
  const row = {
    selectedVariant,
    qty: p?.qty,
  };
  if (p?.paymentType != null && String(p.paymentType).trim() !== "") {
    row.paymentType = String(p.paymentType).trim();
  }
  if (p?.inventoryBindingKey != null && String(p.inventoryBindingKey).trim() !== "") {
    row.inventoryBindingKey = String(p.inventoryBindingKey).trim();
  }
  return row;
}

/**
 * Build a basket object (optionally persist it for a user).
 * @param {object} data - { products, shipping_address, billing_address, shipToDiffAddress, useWalletCredits, couponCode, paymentType }
 * @param {object|null} user - passport user (Customer doc)
 * @param {object} options - { persist?: boolean }
 */
export async function buildBasket(data, user = null, options = {}) {
  const persist = options?.persist === true;
  try {
    if (!data || typeof data !== "object") data = {};

    const {
      products: rawProducts,
      shipping_address,
      billing_address,
      shipToDiffAddress,
      useWalletCredits,
      couponCode,
      paymentType,
      giftWrap,
      giftWrapType,
      note,
    } = data;

    const products = Array.isArray(rawProducts) ? rawProducts : [];
    const userId = user ? user._id : null;

    const giftWrapResolved = resolveGiftWrap({ giftWrap, giftWrapType });

    let basket = {
      products: [],
      shipping_address: shipping_address ? shipping_address : {},
      billing_address: billing_address ? billing_address : {},
      shipToDiffAddress: shipToDiffAddress ? shipToDiffAddress : false,
      useWalletCredits: useWalletCredits ? useWalletCredits : false,
      listedPrice: 0,
      price: 0,
      couponDiscount: 0,
      couponCode: couponCode,
      giftWrap: giftWrapResolved.giftWrap,
      giftWrapType: giftWrapResolved.giftWrapType,
      giftWrapName: giftWrapResolved.giftWrapName,
      giftWrapCharge: giftWrapResolved.giftWrapCharge,
      note: typeof note === "string" ? note : "",
      shippingCharge: 0,
      priceWithoutGst: 0,
      gst: 0,
      walletCredits: 0,
      finalPrice: 0,
      payableAmount: 0,
      paymentType: "gateway",
    };

    let isShippable = false;
    let variantByIdForPersist = null;

    if (products.length > 0) {
      const productVariants = products.map((p) => p.selectedVariant);
      const productList = await ProductVariants.find({
        _id: { $in: productVariants },
      })
        .populate("product")
        .populate("productImages");

      if (productList.length > 0) {
        const settingDetails = await Settings.findOne({}, { gst: 1 }).lean();
        const settingsGstRate = Number(settingDetails?.gst ?? 0) || 0;

        const variantById = new Map(
          productList.map((v) => [String(v._id), v]),
        );
        variantByIdForPersist = variantById;
        for (const inputProduct of products) {
          const variant = variantById.get(String(inputProduct.selectedVariant));
          if (!variant) continue;

          const bindingKey =
            typeof inputProduct.inventoryBindingKey === "string"
              ? inputProduct.inventoryBindingKey.trim()
              : "";
          const metalBinding = parseBindingKey(bindingKey);

          let priceDetails;
          let offerDetails;
          if (metalBinding?.kind === "metal") {
            ({ priceDetails, offerDetails } = await getMetalRowPriceDetails(
              variant,
              metalBinding.id,
            ));
          } else {
            ({ priceDetails, offerDetails } = await getPriceDetails(variant));
          }

          let img = null;
          if (bindingKey && variant.product?._id) {
            img = await resolveImageForBinding(variant.product._id, bindingKey);
          }
          if (!img) {
            const imageRows = Array.isArray(variant.productImages)
              ? variant.productImages
              : [];
            const allImages = imageRows.filter(
              (i) => i?.mimeType && String(i.mimeType).includes("image"),
            );
            img = allImages.length > 0 ? allImages[0].image : null;
          }

          const productListedPrice = priceDetails.listedPrice;
          const productPrice = priceDetails.price;
          const productOfferPrice = Math.round(Number(priceDetails.offerPrice) || 0);
          const unitTax = resolveVariantUnitTax(
            variant,
            productOfferPrice,
            settingsGstRate,
          );
          const unitGrand = productOfferPrice + unitTax;
          const taxName =
            (typeof variant.taxName === "string" && variant.taxName.trim()) ||
            (typeof priceDetails.taxName === "string" && priceDetails.taxName.trim()) ||
            "Tax";

          const quantity = Math.max(1, Math.floor(Number(inputProduct.qty) || 0));
          let availableQuantity = Number(variant.quantity) || 0;
          if (bindingKey && variant.product?._id) {
            const boundAvail = await getAvailableQtyForBinding(
              variant.product._id,
              bindingKey,
            );
            if (boundAvail != null) availableQuantity = boundAvail;
          }

          if (availableQuantity < quantity) {
            const label = variant.product?.productName || "Product";
            return {
              success: false,
              error: `Only ${availableQuantity} piece(s) available for ${label}. You requested ${quantity}.`,
              stockError: true,
            };
          }

          const servableQuantity = quantity;

          const linePaymentType =
            inputProduct.paymentType != null && String(inputProduct.paymentType).trim() !== ""
              ? String(inputProduct.paymentType).trim()
              : undefined;

          const productDetail = {
            product_id: variant.product._id,
            selectedVariant: variant._id,
            qty: servableQuantity,
            img: img,
            title: variant.product.productName,
            seo: variant.product.seo,
            category: resolveCategoryId(variant.product),
            listedPrice: toBasketNumber(productListedPrice),
            price: toBasketNumber(productPrice),
            offerPrice: productOfferPrice,
            discount: 0,
            total: unitGrand * servableQuantity,
            gst: unitTax * servableQuantity,
            taxName,
            taxValue: Number(variant.taxValue ?? priceDetails.taxValue ?? 0) || 0,
            taxValueType: variant.taxValueType || priceDetails.taxValueType || "percent",
            offerDetails,
          };
          if (bindingKey) {
            productDetail.inventoryBindingKey = bindingKey;
          }
          if (linePaymentType) {
            productDetail.paymentType = linePaymentType;
          }

          const finishLabel = await resolveLineFinishLabel(variant, bindingKey);
          if (finishLabel) {
            productDetail.finishLabel = finishLabel;
          }

          basket.products.push(productDetail);
          basket.listedPrice += productListedPrice * servableQuantity;
          basket.price += productOfferPrice * servableQuantity;
          basket.priceWithoutGst += productOfferPrice * servableQuantity;
          basket.gst += unitTax * servableQuantity;
          basket.finalPrice += unitGrand * servableQuantity;
        }

        if (couponCode) {
          const applyCouponResponse = await Coupons.applyCoupon(
            basket,
            couponCode,
            userId,
            true
          );
          if (applyCouponResponse.success) basket = applyCouponResponse.basket;
        }

        // Gift wrap is a flat add-on charge applied AFTER any coupon discount,
        // so coupons never consume the gift-wrap fee.
        if (giftWrapResolved.giftWrapCharge > 0) {
          basket.finalPrice += giftWrapResolved.giftWrapCharge;
        }

        if (paymentType) basket.paymentType = paymentType;

        if (
          basket.shipping_address &&
          basket.shipping_address?.pinCode &&
          basket.finalPrice &&
          basket.shipping_address?.pinCode?.length == 6
        ) {
          try {
            const checkPincode = await IthinkLogistics.getRates(
              basket.shipping_address.pinCode,
              basket.finalPrice
            );
            if (checkPincode?.status == "success") isShippable = true;

            const shouldShippingCharged =
              parseInt(basket.finalPrice) < 1000 ? true : false;
            if (shouldShippingCharged && checkPincode?.status == "success") {
              const allRates = Array.isArray(checkPincode.data)
                ? checkPincode.data
                : [];
              if (allRates.length > 0) {
                const minRate = Math.min(
                  ...allRates.map((item) => Number(item.rate))
                );
                if (Number.isFinite(minRate)) {
                  basket.shippingCharge = minRate;
                  basket.finalPrice += minRate;
                }
              }
            }
          } catch (rateErr) {
            console.warn(
              "Shipping rate lookup failed during basket build:",
              rateErr?.message || rateErr
            );
          }
        }

        basket.payableAmount = basket.finalPrice;

        if (useWalletCredits == true && userId) {
          let walletBalance = await Customers.getWalletBalance(userId);
          let applicableCredits = walletBalance;
          if (applicableCredits > basket.finalPrice) applicableCredits = basket.finalPrice;
          basket.walletCredits = applicableCredits;
          basket.payableAmount = basket.finalPrice - applicableCredits;
        }
      }

      basket.isShippable = isShippable;
    }

    if (persist && userId) {
      const basketToSave = sanitizeBasketForPersist(basket, variantByIdForPersist);
      await Basket.findOneAndUpdate(
        { customer_id: userId },
        { $set: basketToSave },
        { upsert: true, new: true }
      );
    }

    return { success: true, basket };
  } catch (err) {
    const message =
      err && typeof err === "object" && typeof err.message === "string" && err.message.trim()
        ? err.message.trim()
        : err != null
          ? String(err)
          : "Basket build failed";
    return { success: false, error: message };
  }
}

