
import moment from "moment";

import OfferProduct from "../models/productOfferList.model.js";
import ProductOffers from "../models/productOffers.model.js";
import ProductVariants from "../models/productVariants.model.js";
import ProductVariantMetalDetails from "../models/productVariantMetalDetails.model.js";
import Settings from "../models/settings.model.js";
import {
  computeTaxAmount,
  resolveVariantUnitTax,
  variantHasTaxConfig,
} from "./taxCalculation.js";

function variantObjectId(variant) {
  if (variant?._id != null) return variant._id;
  return variant;
}

/** Normalize catalog discount type (metal rows / variants may store odd values from admin forms). */
function normalizeDiscountType(raw) {
  if (raw == null || raw === "") return "percent";
  if (typeof raw === "string") {
    const t = raw.trim().toLowerCase();
    if (t === "percent" || t === "%") return "percent";
    if (t === "fixed" || t === "rs" || t === "amount") return "fixed";
    return "percent";
  }
  if (Array.isArray(raw) && raw.length > 0) return normalizeDiscountType(raw[0]);
  if (typeof raw === "object" && raw != null) {
    if (typeof raw.value === "string") return normalizeDiscountType(raw.value);
    if (typeof raw.type === "string") return normalizeDiscountType(raw.type);
  }
  return "percent";
}

/** Apply product-level discount on a base price (same rules as admin product form). */
function applyCatalogDiscount(price, discount, discountType) {
  const base = Number(price) || 0;
  const off = Number(discount) || 0;
  if (!off || base <= 0) return base;
  const type = normalizeDiscountType(discountType);
  if (type === "fixed") return Math.max(0, base - off);
  return Math.max(0, base * (1 - off / 100));
}

function normalizeOfferPercent(raw) {
  const n = Number(raw) || 0;
  if (n <= 0) return 0;
  // Legacy rows may store 15% as 0.15
  if (n > 0 && n < 1) return n * 100;
  return n;
}

/** Active offer row for a SKU — picks a currently valid offer when several exist. */
async function findActiveOfferForVariant(variant) {
  const variantId = variantObjectId(variant);
  if (!variantId) return null;

  const rows = await OfferProduct.find({ variant: variantId }).lean();
  if (!rows?.length) return null;

  const now = moment();
  let best = null;

  for (const row of rows) {
    if (!row?.offer) continue;

    const offer = await ProductOffers.findById(row.offer).lean();
    if (!offer?.offerPeriod?.length) continue;

    const start = moment(offer.offerPeriod[0]).startOf("day");
    const end = moment(offer.offerPeriod[1]).endOf("day");
    if (now.isBefore(start) || now.isAfter(end)) continue;

    const perProduct = normalizeOfferPercent(row.offerPercent);
    const defaultPct = normalizeOfferPercent(offer.defaultDiscount);
    const effectivePct = perProduct > 0 ? perProduct : defaultPct;

    const candidate = {
      name: offer.name,
      period: offer.offerPeriod,
      display: offer.display,
      percent: perProduct,
      defaultPercent: defaultPct,
      value: Number(row.offerValue) || 0,
      image: offer.image,
      _effectivePct: effectivePct,
      _updatedAt: row.updatedAt ? new Date(row.updatedAt).getTime() : 0,
    };

    if (
      !best ||
      candidate._effectivePct > best._effectivePct ||
      (candidate._effectivePct === best._effectivePct &&
        candidate._updatedAt > best._updatedAt)
    ) {
      best = candidate;
    }
  }

  if (!best) return null;
  delete best._effectivePct;
  delete best._updatedAt;
  return best;
}

function pickBestOfferFromRows(rows, offersById, now = moment()) {
  let best = null;
  for (const row of rows) {
    if (!row?.offer) continue;

    const offer = offersById.get(String(row.offer));
    if (!offer?.offerPeriod?.length) continue;

    const start = moment(offer.offerPeriod[0]).startOf("day");
    const end = moment(offer.offerPeriod[1]).endOf("day");
    if (now.isBefore(start) || now.isAfter(end)) continue;

    const perProduct = normalizeOfferPercent(row.offerPercent);
    const defaultPct = normalizeOfferPercent(offer.defaultDiscount);
    const effectivePct = perProduct > 0 ? perProduct : defaultPct;

    const candidate = {
      name: offer.name,
      period: offer.offerPeriod,
      display: offer.display,
      percent: perProduct,
      defaultPercent: defaultPct,
      value: Number(row.offerValue) || 0,
      image: offer.image,
      _effectivePct: effectivePct,
      _updatedAt: row.updatedAt ? new Date(row.updatedAt).getTime() : 0,
    };

    if (
      !best ||
      candidate._effectivePct > best._effectivePct ||
      (candidate._effectivePct === best._effectivePct &&
        candidate._updatedAt > best._updatedAt)
    ) {
      best = candidate;
    }
  }

  if (!best) return null;
  delete best._effectivePct;
  delete best._updatedAt;
  return best;
}

async function batchLoadActiveOffersForVariants(variantIds) {
  const map = new Map();
  const ids = [...new Set((variantIds || []).map((id) => String(id)).filter(Boolean))];
  if (!ids.length) return map;

  const offerRows = await OfferProduct.find({ variant: { $in: ids } }).lean();
  if (!offerRows.length) return map;

  const offerIds = [
    ...new Set(offerRows.map((row) => row.offer).filter(Boolean).map(String)),
  ];
  const offers = await ProductOffers.find({ _id: { $in: offerIds } }).lean();
  const offersById = new Map(offers.map((offer) => [String(offer._id), offer]));

  const rowsByVariant = new Map();
  for (const row of offerRows) {
    const vid = String(row.variant);
    if (!rowsByVariant.has(vid)) rowsByVariant.set(vid, []);
    rowsByVariant.get(vid).push(row);
  }

  const now = moment();
  for (const [vid, rows] of rowsByVariant) {
    const best = pickBestOfferFromRows(rows, offersById, now);
    if (best) map.set(vid, best);
  }
  return map;
}

async function createPriceDetailsContext(variantIds = []) {
  const [settingDetails, offersByVariantId] = await Promise.all([
    Settings.findOne({}, { gst: 1 }),
    batchLoadActiveOffersForVariants(variantIds),
  ]);
  const settingsGstRate = Number(settingDetails?.gst ?? 0) || 0;
  return { settingsGstRate, offersByVariantId };
}

function computePriceDetails(variant, settingsGstRate, offerDetails) {
  const mrp = Number(variant?.price ?? 0) || 0;
  const finalPrice = Number(variant?.finalPrice ?? mrp) || 0;
  let effectiveOfferPercent = 0;
  if (offerDetails) {
    const perProduct = Number(offerDetails.percent) || 0;
    const defaultPct = Number(offerDetails.defaultPercent) || 0;
    effectiveOfferPercent = perProduct > 0 ? perProduct : defaultPct;
  }

  const productDiscountPercent = Number(variant?.discount ?? 0) || 0;

  // Same as admin Offers UI: % off selling price (finalPrice after product discount).
  let offerPrice;
  if (offerDetails && effectiveOfferPercent > 0) {
    offerPrice = finalPrice * (1 - effectiveOfferPercent / 100);
    if (offerPrice < 0) offerPrice = 0;
  } else {
    offerPrice = finalPrice;
  }

  const offerPriceExcl = Math.round(Number(offerPrice) || 0);
  const baseMrp = Math.round(Number(mrp) || 0);
  const sellingExclTax = Math.round(Number(finalPrice) || 0);

  const taxFromVariant = resolveVariantUnitTax(variant, offerPriceExcl, settingsGstRate);
  const grandTotal = Math.round(offerPriceExcl + taxFromVariant);

  const taxMeta = variantHasTaxConfig(variant)
    ? {
        valueType: variant?.taxValueType,
        taxValueType: variant?.taxValueType,
        taxValue: variant?.taxValue,
        defaultValue: variant?.taxValue ?? settingsGstRate,
      }
    : settingsGstRate > 0
      ? { taxValueType: "percent", taxValue: settingsGstRate, defaultValue: settingsGstRate }
      : null;

  // Storefront MRP / savings: compare catalog base → pay price, all excluding tax.
  const discountedAmount = Math.max(0, baseMrp - offerPriceExcl);
  const totalDiscountPercent =
    baseMrp > 0 ? (discountedAmount / baseMrp) * 100 : 0;
  const listedWithTax = Math.round(baseMrp + computeTaxAmount(baseMrp, taxMeta));

  const taxName =
    (typeof variant?.taxName === "string" && variant.taxName.trim()) || "GST";

  const priceDetails = {
    mrp: baseMrp.toFixed(2),
    listedPrice: baseMrp.toFixed(2),
    price: sellingExclTax.toFixed(2),
    offerPrice: offerPriceExcl.toFixed(2),
    gst: Number(taxFromVariant || 0).toFixed(2),
    priceWithGst: Number(listedWithTax || 0).toFixed(2),
    finalPrice: sellingExclTax.toFixed(2),
    totalDiscountValue: Number(discountedAmount || 0).toFixed(2),
    totalDiscountPercent: Number(totalDiscountPercent || 0).toFixed(2),
    gstAmount: Number(taxFromVariant || 0).toFixed(2),
    grandTotal: Number(grandTotal || 0).toFixed(2),
    taxName,
    taxValue: Number(variant?.taxValue ?? settingsGstRate) || 0,
    taxValueType: variant?.taxValueType || "percent",
  };

  if (offerDetails) {
    offerDetails.productDiscountPercent = productDiscountPercent;
    offerDetails.offerDiscountPercent = effectiveOfferPercent;
  } else {
    let name = null;
    if (productDiscountPercent > 0) {
      name = `${productDiscountPercent}% off on selling price`;
    } else if (variant?.making?.discount && variant.making.discount > 0) {
      name = `${variant.making.discount}% off on making price`;
    }
    offerDetails = {
      name,
      productDiscountPercent,
      offerDiscountPercent: 0,
    };
  }

  return {
    priceDetails,
    offerDetails,
  };
}

function buildMetalRowVariant(variant, row) {
  const mrp = Number(row.price ?? 0) || 0;
  const discountVal =
    row.discount != null ? Number(row.discount) || 0 : Number(variant?.discount ?? 0) || 0;
  const discountType = normalizeDiscountType(row.discountType ?? variant?.discountType);
  const storedFinal = Number(row.finalPrice);
  const finalPrice =
    Number.isFinite(storedFinal) && storedFinal > 0
      ? storedFinal
      : applyCatalogDiscount(mrp, discountVal, discountType);

  return {
    _id: variant._id,
    price: mrp,
    finalPrice,
    discount: discountVal,
    discountType,
    making: variant?.making,
    taxType: variant?.taxType,
    taxName: variant?.taxName,
    taxValue: variant?.taxValue,
    taxValueType: variant?.taxValueType,
  };
}

function offerDetailsForVariant(variant, ctx) {
  const vid = String(variantObjectId(variant) || "");
  const raw = ctx?.offersByVariantId?.get(vid) || null;
  return raw ? { ...raw } : null;
}

const getPriceDetails = async (variant) => {
  const settingDetails = await Settings.findOne({}, { gst: 1 });
  const settingsGstRate = Number(settingDetails?.gst ?? 0) || 0;
  const offerDetails = await findActiveOfferForVariant(variant);
  return computePriceDetails(variant, settingsGstRate, offerDetails);
};

function getPriceDetailsWithContext(variant, ctx) {
  return computePriceDetails(
    variant,
    ctx?.settingsGstRate ?? 0,
    offerDetailsForVariant(variant, ctx),
  );
}

const getMetalRowPriceDetails = async (variant, metalComponentId) => {
  if (!variant?._id || !metalComponentId) {
    return getPriceDetails(variant);
  }
  const row = await ProductVariantMetalDetails.findOne({
    variant: variant._id,
    component: metalComponentId,
  }).lean();
  if (!row) {
    return getPriceDetails(variant);
  }
  const [settingDetails, offerDetails] = await Promise.all([
    Settings.findOne({}, { gst: 1 }),
    findActiveOfferForVariant(variant),
  ]);
  const settingsGstRate = Number(settingDetails?.gst ?? 0) || 0;
  return computePriceDetails(
    buildMetalRowVariant(variant, row),
    settingsGstRate,
    offerDetails,
  );
};

function getMetalRowPriceDetailsWithContext(
  variant,
  metalComponentId,
  ctx,
  metalDetailsRows = [],
) {
  if (!variant?._id || !metalComponentId) {
    return getPriceDetailsWithContext(variant, ctx);
  }
  const row = (metalDetailsRows || []).find(
    (md) => md && String(md.component || md.component?._id) === String(metalComponentId),
  );
  if (!row) {
    return getPriceDetailsWithContext(variant, ctx);
  }
  return computePriceDetails(
    buildMetalRowVariant(variant, row),
    ctx?.settingsGstRate ?? 0,
    offerDetailsForVariant(variant, ctx),
  );
}

const updateProductPrice = async (products = []) => {
  var bulkOps = [];
  var settingDetails = await Settings.findOne({}, { gst: 1 });
  var gst = settingDetails.gst;
  var gstMultiplier = gst / 100;
  var productGstMultiplier = 1 + gst / 100;
  var matchProductQuery = {};
  if (products.atlength > 0) {
    matchProductQuery[_id] = { $in: products };
  }
  var productPrices = await ProductVariants.aggregate([
    { $match: matchProductQuery },
    {
      $lookup: {
        from: "productoffers",
        let: {
          variantId: "$_id",
        },
        pipeline: [
          {
            $match: {
              "offerPeriod.0": { $lte: moment().endOf("day").toDate() },
              "offerPeriod.1": { $gte: moment().startOf("day").toDate() },
            },
          },
          {
            $lookup: {
              from: "productofferlists",
              localField: "_id",
              foreignField: "offer",
              pipeline: [
                {
                  $match: {
                    $expr: { $eq: ["$variant", "$$variantId"] },
                  },
                },
                { $limit: 1 },
              ],
              as: "productsList",
            },
          },
          { $unwind: { path: "$productsList" } },
          {
            $project: {
              name: "$name",
              period: "$offerPeriod",
              display: "$display",
              percent: "$productsList.offerPercent",
              value: "$productsList.offerValue",
            },
          },
        ],
        as: "offer",
      },
    },
    { $unwind: { path: "$offer", preserveNullAndEmptyArrays: true } },
    {
      $addFields: {
        "priceDetails.price": "$price",
        "priceDetails.priceWithGst": { $multiply: ["$price", productGstMultiplier] },
        "priceDetails.finalPrice": {
          $cond: {
            if: { $gt: ["$offers.percent", 0] },
            then: {
              $multiply: [
                "$finalPrice",
                { $subtract: [1, { $divide: ["$offers.percent", 100] }] },
              ],
            },
            else: "$finalPrice",
          },
        },
      },
    },
    {
      $addFields: {
        "priceDetails.totalDiscountValue": {
          $subtract: ["$priceDetails.price", "$priceDetails.finalPrice"],
        },
        "priceDetails.totalDiscountPercent": {
          $multiply: [
            {
              $divide: [
                { $subtract: ["$priceDetails.price", "$priceDetails.finalPrice"] },
                "$priceDetails.price",
              ],
            },
            100,
          ],
        },
        "priceDetails.grandTotal": {
          $multiply: ["$priceDetails.finalPrice", productGstMultiplier],
        },
      },
    },
  ]);
  if (productPrices.length > 0) {
    for (const productPrice of productPrices) {
      bulkOps.push({
        updateOne: {
          filter: {
            _id: productPrice._id,
          },
          update: {
            $set: {
              priceDetails: productPrice.priceDetails,
            },
          },
        },
      });
    }
  }
  if (bulkOps.length > 0) {
    await ProductVariants.bulkWrite(bulkOps);
  }
};
export default {
  getPriceDetails,
  getPriceDetailsWithContext,
  getMetalRowPriceDetails,
  getMetalRowPriceDetailsWithContext,
  createPriceDetailsContext,
  updateProductPrice,
  findActiveOfferForVariant,
};
