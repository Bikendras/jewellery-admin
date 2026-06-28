import mongoose from "mongoose";
import moment from "moment";

import CouponUsage from "./couponUsage.model.js";
import ProductVariants from "./productVariants.model.js";
import Orders from "./orders.model.js";
import Orderstatus from "./orderstatus.model.js";
import OrderPayment from "./orderPayment.model.js";

const Schema = mongoose.Schema;

const CouponSchema = new Schema(
  {
    created_user: {
      required: true,
      type: Object,
    },
    couponCode: {
      type: String,
      required: true,
      trim: true,
      unique: true
    },
    description: {
      type: String,
      trim: true,
    },
    couponValidity:[{
        type: Date,
        required: true,
    }],
    couponType:{
      type:String,
      required:true
    },
    applicableOnUsers:[{
      type: Schema.Types.ObjectId,
      ref: 'Customer',
      index:true
    }],
    applicableOnCategories:[{
      type: Schema.Types.ObjectId,
      ref: 'Categories',
      index:true
    }],
    applicableOnProducts:[{
      type: Schema.Types.ObjectId,
      ref: 'ProductVariants',
      index:true
    }],
    /** Parent Products._id resolved from applicableOnProducts — all variants qualify. */
    applicableOnParentProducts:[{
      type: Schema.Types.ObjectId,
      ref: 'Products',
      index:true
    }],
    minCartValue: Number,
    maxDiscount: Number,
    offerType: String,
    offerValue: Number,
    couponName: String,
    tnc: String,
  },
  {
    timestamps: true,
  }
);

const Coupons = mongoose.model("Coupons", CouponSchema);

/**
 * Returns true if the customer has already redeemed this coupon on a paid/confirmed order.
 * Checks CouponUsage first, then falls back to paid orders (covers legacy rows missing couponId).
 */
Coupons.hasCustomerUsed = async (couponId, customerId, couponCode = null) => {
  if (!customerId) return false;
  const cid = String(customerId);

  if (couponId) {
    const used = await CouponUsage.exists({ coupon: couponId, customer: cid });
    if (used) return true;
  }

  const code = couponCode ? String(couponCode).trim() : "";
  const couponMatch = [];
  if (couponId) couponMatch.push({ couponId });
  if (code) {
    couponMatch.push({
      couponCode: new RegExp(`^${code.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
    });
  }
  if (!couponMatch.length) return false;

  const redeemedStatuses = await Orderstatus.find({
    type: { $in: ["confirmed", "delivered", "shipped", "completed", "processing"] },
  })
    .select("_id")
    .lean();
  const redeemedStatusIds = redeemedStatuses.map((s) => s._id);

  const paidOrderIds = await OrderPayment.find({ isPaymentAmountPaid: true }).distinct("order");
  const redeemedOrderFilters = [
    ...(redeemedStatusIds.length ? [{ orderStatus: { $in: redeemedStatusIds } }] : []),
    ...(paidOrderIds.length ? [{ _id: { $in: paidOrderIds } }] : []),
  ];
  if (!redeemedOrderFilters.length) return false;

  const priorOrder = await Orders.findOne({
    customer: cid,
    couponDiscount: { $gt: 0 },
    $and: [{ $or: couponMatch }, { $or: redeemedOrderFilters }],
  })
    .select("_id")
    .lean();

  return Boolean(priorOrder);
};

/** Resolve parent product IDs from variant IDs (for coupon save / legacy coupons). */
Coupons.resolveParentProductIds = async (variantIds) => {
  const ids = (variantIds || []).map((id) => String(id)).filter(Boolean);
  if (!ids.length) return [];
  const rows = await ProductVariants.find({ _id: { $in: ids } })
    .select("product")
    .lean();
  const parents = new Set();
  for (const row of rows) {
    if (row?.product) parents.add(String(row.product));
  }
  return [...parents];
};

function linePayableAmount(product) {
  const unit = Number(product?.offerPrice ?? product?.total ?? 0) || 0;
  const qty = Math.max(1, Math.floor(Number(product?.qty) || 1));
  return unit * qty;
}

function basketMerchandiseTotal(products) {
  return (products || []).reduce((sum, p) => sum + linePayableAmount(p), 0);
}

function lineVariantId(product) {
  if (product?.selectedVariant == null) return "";
  return String(
    typeof product.selectedVariant === "object" && product.selectedVariant._id != null
      ? product.selectedVariant._id
      : product.selectedVariant,
  );
}

function lineParentProductId(product) {
  if (product?.product_id == null) return "";
  return String(
    typeof product.product_id === "object" && product.product_id._id != null
      ? product.product_id._id
      : product.product_id,
  );
}

function categoryMatches(product, categoryIds) {
  const cat = product?.category;
  const catId =
    cat != null && typeof cat === "object" && cat._id != null
      ? String(cat._id)
      : cat != null
        ? String(cat)
        : "";
  if (!catId) return false;
  return (categoryIds || []).some((id) => String(id) === catId);
}

function productMatchesWithScope(product, productScope) {
  const variantId = lineVariantId(product);
  const parentProductId = lineParentProductId(product);
  if (!variantId && !parentProductId) return false;

  const variantIds = productScope?.variantIds ?? new Set();
  const parentProductIds = productScope?.parentProductIds ?? new Set();

  if (variantId && variantIds.has(variantId)) return true;
  if (parentProductId && parentProductIds.has(parentProductId)) return true;
  // Legacy: applicableOnProducts sometimes stored parent id directly
  if (parentProductId && variantIds.has(parentProductId)) return true;
  return false;
}

Coupons.lineMatchesProductCoupon = (product, couponDetails) => {
  if (!couponDetails || couponDetails.couponType !== "product") return false;
  const variantIds = new Set((couponDetails.applicableOnProducts || []).map(String));
  const parentProductIds = new Set(
    (couponDetails.applicableOnParentProducts || []).map(String).filter(Boolean),
  );
  return productMatchesWithScope(product, { variantIds, parentProductIds });
};

async function buildProductCouponScope(couponDetails) {
  const variantIds = new Set((couponDetails.applicableOnProducts || []).map(String));
  let parentList = (couponDetails.applicableOnParentProducts || [])
    .map(String)
    .filter(Boolean);
  if (!parentList.length && variantIds.size) {
    parentList = await Coupons.resolveParentProductIds([...variantIds]);
  }
  return {
    variantIds,
    parentProductIds: new Set(parentList),
  };
}

function lineQualifiesForCoupon(product, couponDetails, productScope) {
  if (couponDetails.couponType === "category") {
    return categoryMatches(product, couponDetails.applicableOnCategories);
  }
  if (couponDetails.couponType === "product") {
    return productMatchesWithScope(product, productScope);
  }
  return true;
}

Coupons.applyCoupon = async (basket, couponCode, userId=null, updateBasket = false) => {
  var couponDetails = await Coupons.findOne({couponCode: { $regex : new RegExp(`^${couponCode}$`, "i") } });
  if(!couponDetails){
    return {
      success: false,
      message: `Invalid Coupon Code`,
    }
  }
  //check validity
  var validityStartDate = moment(couponDetails.couponValidity[0]).startOf("day");
  var validityEndDate = moment(couponDetails.couponValidity[1]).endOf("day");
  var currentDate = moment();
  if(currentDate<validityStartDate || currentDate>validityEndDate){
    return {
      success: false,
      message: `This coupon has expired`,
    }
  }
  if (couponDetails.couponType === "user" && userId) {
    const uid = String(userId);
    const allowed = (couponDetails.applicableOnUsers || []).some(
      (id) => String(id) === uid,
    );
    if (!allowed) {
      return {
        success: false,
        message: `This coupon is not available for your account`,
      };
    }
  }

  // Enforce single-use per customer (only counts confirmed/paid orders).
  if (userId) {
    const alreadyUsed = await Coupons.hasCustomerUsed(
      couponDetails._id,
      userId,
      couponDetails.couponCode,
    );
    if (alreadyUsed) {
      return {
        success: false,
        message: `You have already used this coupon`,
      };
    }
  }

  const productScope =
    couponDetails.couponType === "product"
      ? await buildProductCouponScope(couponDetails)
      : null;

  const products = Array.isArray(basket.products) ? basket.products : [];
  let applicableCartValue = basketMerchandiseTotal(products);
  if (couponDetails.couponType === "category" || couponDetails.couponType === "product") {
    applicableCartValue = products
      .filter((product) => lineQualifiesForCoupon(product, couponDetails, productScope))
      .reduce((acc, product) => acc + linePayableAmount(product), 0);
  }

  if (
    (couponDetails.couponType === "product" || couponDetails.couponType === "category") &&
    applicableCartValue <= 0
  ) {
    return {
      success: false,
      message: `This coupon is not applicable to items in your cart`,
    };
  }

  if(couponDetails.minCartValue && couponDetails.minCartValue>applicableCartValue){
    //return error
    return {
      success: false,
      message: `Add items of ₹${parseInt(couponDetails.minCartValue-applicableCartValue)} to the cart`,
    }
  }
  let discountAmount = 0;
  if(couponDetails.offerType=="fixed"){
    discountAmount = Number(couponDetails.offerValue || 0);
  }
  else if(couponDetails.offerType=="percent"){
    const offerPct = Number(couponDetails.offerValue) || 0;
    var percentDiscountAmount = (applicableCartValue * offerPct) / 100;
    if (couponDetails.maxDiscount && percentDiscountAmount > couponDetails.maxDiscount) {
      discountAmount = Number(couponDetails.maxDiscount);
    } else {
      discountAmount = percentDiscountAmount;
    }
  }
  discountAmount = Math.round(Number(discountAmount) || 0);
  // Never let discount exceed applicable cart value.
  if (discountAmount > applicableCartValue) discountAmount = applicableCartValue;
  if(updateBasket){
    const merchandiseTotal = basketMerchandiseTotal(products);
    const perProductDiscountPercent =
      applicableCartValue > 0 ? (discountAmount * 100) / applicableCartValue : 0;
    basket.couponCode= couponCode;
    basket.couponId= couponDetails._id;
    basket.couponDiscount = discountAmount;
    const nonMerchandise = Math.max(0, Number(basket.finalPrice || 0) - merchandiseTotal);
    basket.finalPrice = Math.max(0, merchandiseTotal - discountAmount + nonMerchandise);
    var updatedProducts = products.map((product)=>{
      const applies = lineQualifiesForCoupon(product, couponDetails, productScope);
      if (!applies) {
        return product;
      }
      const linePay = linePayableAmount(product);
      const lineDiscount = (linePay * perProductDiscountPercent) / 100;
      const lineAfter = Math.max(0, linePay - lineDiscount);
      const qty = Math.max(1, Math.floor(Number(product.qty) || 1));
      const { offerDetails: _od, discountType: _dt, ...rest } = product || {};
      return {
        ...rest,
        discount: lineDiscount / qty,
        total: lineAfter / qty,
      };
    });
    basket.products = updatedProducts;
  }
  
  return {
    success: true,
    message: "Coupon Applied",
    basket: basket,
    coupon: {
      _id: couponDetails._id,
      couponCode: couponDetails.couponCode,
      couponName: couponDetails.couponName,
      offerType: couponDetails.offerType,
      offerValue: couponDetails.offerValue,
      maxDiscount: couponDetails.maxDiscount,
    },
    discountAmount,
  }
}

export default Coupons;
