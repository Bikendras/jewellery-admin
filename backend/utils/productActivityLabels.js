import Productimages from "../models/productimages.model.js";
import Products from "../models/products.model.js";
import ProductVariants from "../models/productVariants.model.js";

function refLabel(x) {
  if (!x || typeof x !== "object") return "";
  return x.name || x.title || x.value || "";
}

/** SKU label: productCode — Color: Gold · Size: 7 */
export function formatSkuVariantName(variant) {
  if (!variant || typeof variant !== "object") return "Unknown variant";
  const code = variant.productCode || "";
  const combo = variant.variantCombination;
  if (!Array.isArray(combo) || !combo.length) {
    return code || "SKU";
  }
  const parts = combo
    .map((o) => {
      if (!o || typeof o !== "object") return "";
      const master = o.variant?.name || "";
      const option = o.name || o.value || "";
      return master ? `${master}: ${option}` : option;
    })
    .filter(Boolean);
  return [code, parts.join(" · ")].filter(Boolean).join(" — ") || code || "SKU";
}

function formatMetalComponentLabel(m) {
  if (!m || typeof m !== "object") return "Metal";
  const mt = refLabel(m.metalType);
  const mp = refLabel(m.metalPurity);
  const mc = refLabel(m.metalColor);
  const left = mt && mp ? `${mt} (${mp})` : mt || mp;
  const right = [left, mc].filter(Boolean).join(" · ");
  return right ? `Metal — ${right}` : "Metal";
}

function formatStoneComponentLabel(s) {
  if (!s || typeof s !== "object") return "Stone";
  const t = refLabel(s.stoneType);
  const c = refLabel(s.stoneColor);
  const mid = [t, c].filter(Boolean).join(" · ");
  return mid ? `Stone — ${mid}` : "Stone";
}

function formatDiamondComponentLabel(d) {
  if (!d || typeof d !== "object") return "Diamond";
  const dvs = d.diamondVariants;
  if (!Array.isArray(dvs) || !dvs.length) return "Diamond";
  const parts = dvs
    .map((row) => {
      if (!row || typeof row !== "object") return "";
      const master = refLabel(row.variantMaster);
      const val = refLabel(row.variantValue);
      if (master && val) return `${master}: ${val}`;
      return master || val;
    })
    .filter(Boolean);
  return parts.length ? `Diamond — ${parts.join("; ")}` : "Diamond";
}

export const PRODUCT_IMAGE_ACTIVITY_POPULATE = [
  {
    path: "productVariant",
    select: "productCode variantCombination",
    populate: {
      path: "variantCombination",
      select: "name value",
      populate: { path: "variant", select: "name" },
    },
  },
  { path: "metalComponent", populate: ["metalType", "metalPurity", "metalColor"] },
  { path: "stoneComponent", populate: ["stoneType", "stoneColor"] },
  {
    path: "diamondComponent",
    populate: [{ path: "diamondVariants", populate: ["variantMaster", "variantValue"] }],
  },
];

export function variantNameFromImageDoc(doc) {
  if (!doc) return "Shared (all variants)";
  const pv = doc.productVariant;
  if (pv && typeof pv === "object" && (pv.productCode || pv.variantCombination)) {
    return formatSkuVariantName(pv);
  }
  if (doc.metalComponent && typeof doc.metalComponent === "object") {
    return formatMetalComponentLabel(doc.metalComponent);
  }
  if (doc.stoneComponent && typeof doc.stoneComponent === "object") {
    return formatStoneComponentLabel(doc.stoneComponent);
  }
  if (doc.diamondComponent && typeof doc.diamondComponent === "object") {
    return formatDiamondComponentLabel(doc.diamondComponent);
  }
  return "Shared (all variants)";
}

export async function getProductName(productId) {
  if (!productId) return "Unknown";
  const product = await Products.findById(productId).select("productName").lean();
  return product?.productName || "Unknown";
}

export async function getProductImageActivityContext(imageId) {
  const doc = await Productimages.findById(imageId).populate(
    PRODUCT_IMAGE_ACTIVITY_POPULATE
  );
  const productId = doc?.product_id;
  const productName = await getProductName(productId);
  const variantName = variantNameFromImageDoc(doc);
  return {
    productId: productId != null ? String(productId) : null,
    productName,
    variantName,
  };
}

const VARIANT_POPULATE = {
  path: "variantCombination",
  select: "name value",
  populate: { path: "variant", select: "name" },
};

export async function getInventoryActivityContext(
  variantId,
  { bindingLabel = "", bindingKey = "" } = {}
) {
  const variant = await ProductVariants.findById(variantId)
    .select("product productCode")
    .populate({ path: "product", select: "productName" })
    .populate(VARIANT_POPULATE)
    .lean();

  const productName =
    variant?.product?.productName || (await getProductName(variant?.product)) || "Unknown";

  let variantName = String(bindingLabel || "").trim();
  if (!variantName && String(bindingKey || "").trim()) {
    variantName = String(bindingKey).trim();
  }
  if (!variantName) {
    variantName = formatSkuVariantName(variant);
  }

  return {
    productId:
      variant?.product?._id != null
        ? String(variant.product._id)
        : variant?.product
          ? String(variant.product)
          : null,
    productName,
    variantName: variantName || "Unknown variant",
  };
}

export function productImageAddedDescription(imageId, productName, variantName) {
  return `Added product image (${imageId}) in product - ${productName} (${variantName})`;
}

export function productImageUpdatedDescription(imageId, productName, variantName) {
  return `Updated product image(${imageId}) of product - ${productName} (${variantName})`;
}

export function productImageDeletedDescription(imageId, productName, variantName) {
  return `Deleted product image (${imageId}) of product - ${productName} (${variantName})`;
}

export function inventoryAddedDescription(productName, variantName) {
  return `Added new inventory in product - ${productName} (${variantName})`;
}

export function inventoryRemovedDescription(productName, variantName) {
  return `Removed inventory from product - ${productName} (${variantName})`;
}
