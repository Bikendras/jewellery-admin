/**
 * Map product-image style binding keys (see productImageBindings.js) to
 * ProductVariant ids that receive stock changes. Stock only exists on SKUs;
 * metal/stone/diamond rows are labels + first SKU when multiple SKUs exist.
 */

import { buildInventoryVariantBindingOptions } from "./productImageBindings";

export function resolveInventoryVariantTargets(product, bindingKey) {
  const vps = (product?.variant_products || []).filter((v) => v?._id);
  if (!vps.length) return [];
  const k = (bindingKey || "").trim();
  if (!k) {
    return vps.map((v) => String(v._id));
  }
  const idx = k.indexOf(":");
  if (idx === -1) return [String(vps[0]._id)];
  const kind = k.slice(0, idx);
  const id = k.slice(idx + 1);
  if (kind === "sku" && id) {
    const ok = vps.some((v) => String(v._id) === String(id));
    return ok ? [String(id)] : [];
  }
  if (kind === "metal" || kind === "stone" || kind === "diamond") {
    return [String(vps[0]._id)];
  }
  return [String(vps[0]._id)];
}

export function bindingLabelFromOptions(options, bindingKey) {
  if (!Array.isArray(options)) return "";
  const row = options.find((o) => o && o.value === bindingKey);
  return row?.label ? String(row.label) : "";
}

/** Variant-component options for remove inventory (no shared row). */
export function buildInventoryRemoveBindingOptions(product, metals = []) {
  return buildInventoryVariantBindingOptions(product, metals);
}
