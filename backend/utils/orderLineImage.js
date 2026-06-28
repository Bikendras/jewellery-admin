import mongoose from "mongoose";
import Productimages from "../models/productimages.model.js";
import { parseBindingKey } from "./metalComponentStock.js";
import { coerceImageUrlString, normalizeAbsoluteImageUrl } from "./imageUrlUtils.js";

function componentFieldForKind(kind) {
  if (kind === "metal") return "metalComponent";
  if (kind === "stone") return "stoneComponent";
  if (kind === "diamond") return "diamondComponent";
  return null;
}

function toProductObjectId(productId) {
  const raw =
    productId && typeof productId === "object" && productId._id != null
      ? productId._id
      : productId;
  if (raw == null || raw === "") return null;
  if (mongoose.isValidObjectId(raw)) return new mongoose.Types.ObjectId(String(raw));
  return raw;
}

async function firstProductImage(productId, query = {}) {
  const pid = toProductObjectId(productId);
  if (!pid) return null;
  const pi = await Productimages.findOne({
    product_id: pid,
    isActive: { $ne: false },
    ...query,
  })
    .sort({ order: 1 })
    .select("image")
    .lean();
  const raw = coerceImageUrlString(pi?.image);
  return normalizeAbsoluteImageUrl(raw) || raw;
}

/** Finish/SKU-tagged product media for a binding key (e.g. metal:componentId). */
export async function resolveImageForBinding(productId, bindingKey) {
  const key = String(bindingKey || "").trim();
  const parsed = key ? parseBindingKey(key) : null;
  const pid = toProductObjectId(productId);
  if (!parsed || !pid) return null;

  if (parsed.kind === "sku" && parsed.id) {
    const variantId = mongoose.isValidObjectId(parsed.id)
      ? new mongoose.Types.ObjectId(parsed.id)
      : parsed.id;
    const tagged = await firstProductImage(pid, { productVariant: variantId });
    if (tagged) return tagged;
  }

  if (["metal", "stone", "diamond"].includes(parsed.kind) && parsed.id) {
    const field = componentFieldForKind(parsed.kind);
    const componentId = mongoose.isValidObjectId(parsed.id)
      ? new mongoose.Types.ObjectId(parsed.id)
      : parsed.id;
    if (field) {
      const tagged = await firstProductImage(pid, { [field]: componentId });
      if (tagged) return tagged;
    }
  }

  return null;
}

/**
 * Image for an order/basket line. When inventoryBindingKey is set, tagged finish/SKU
 * media wins over line.img (basket often stores the first variant image only).
 */
export async function resolveOrderLineImageUrl(line) {
  try {
    const row =
      line && typeof line.toObject === "function" ? line.toObject() : line || {};

    const productId =
      row.product_id ||
      (row.product && typeof row.product === "object" ? row.product._id : row.product);

    const bindingKey = String(row.inventoryBindingKey || "").trim();
    if (bindingKey && productId) {
      const bound = await resolveImageForBinding(productId, bindingKey);
      if (bound) return bound;
    }

    const direct = normalizeAbsoluteImageUrl(row.img ?? row.image);
    if (direct) return direct;
    const rawImg = row.img ?? row.image;
    if (rawImg != null && String(rawImg).trim()) return String(rawImg).trim();

    if (!productId) return null;

    const shared = await firstProductImage(productId, {
      productVariant: null,
      metalComponent: null,
      diamondComponent: null,
      stoneComponent: null,
    });
    if (shared) return shared;

    return firstProductImage(productId);
  } catch (e) {
    console.log("resolveOrderLineImageUrl failed:", e?.message || e);
    return null;
  }
}
