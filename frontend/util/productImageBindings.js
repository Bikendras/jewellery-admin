/** Labels and payload mapping for product image → SKU / variant component bindings (admin). */

import {
  formatVariantComponentLabel,
  resolveTypeKey,
} from "./variantComponents";

function refLabel(x) {
  if (!x || typeof x !== "object") return "";
  return x.name || x.title || x.value || "";
}

export function formatSkuRow(v) {
  if (!v) return "";
  const code = v.productCode || "";
  const combo = v.variantCombination;
  if (!Array.isArray(combo) || !combo.length) return code;
  const parts = combo
    .map((o) => {
      if (!o || typeof o !== "object") return "";
      const mn = o.variant?.name || "";
      const on = o.name || o.value || "";
      return mn ? `${mn}: ${on}` : on;
    })
    .filter(Boolean);
  return [code, parts.join(" · ")].filter(Boolean).join(" — ");
}

/** @deprecated use formatVariantComponentRow */
export function formatMetalRow(m, metals = []) {
  return formatVariantComponentRow(m, metals);
}

export function formatVariantComponentRow(m, metals = []) {
  if (!m || typeof m !== "object") return "Variant";
  const label = formatVariantComponentLabel(m, metals, []);
  return label || "Variant";
}

export function bindingKeyFromRecord(rec) {
  if (!rec) return "";
  const pv = rec.productVariant;
  if (pv != null && pv !== "") {
    const id = typeof pv === "object" && pv._id != null ? pv._id : pv;
    if (id) return `sku:${id}`;
  }
  const mc = rec.metalComponent;
  if (mc != null && mc !== "") {
    const id = typeof mc === "object" && mc._id != null ? mc._id : mc;
    if (id) return `metal:${id}`;
  }
  return "";
}

export function formatBindingSummary(record, metals = []) {
  if (record?.inventoryBindingLabel) {
    return String(record.inventoryBindingLabel);
  }
  const mc = record.metalComponent;
  if (mc && typeof mc === "object" && mc._id) {
    return formatVariantComponentRow(mc, metals);
  }
  return "Shared (all variants)";
}

/** First variant-component binding key for default selection (no SKU rows). */
export function defaultVariantBindingKey(product) {
  const rows = product?.productMetalComponents || [];
  const def = rows.find((row) => row?.isDefault && row?._id);
  if (def?._id) return `metal:${def._id}`;
  const m = rows.find((row) => row?._id);
  return m?._id ? `metal:${m._id}` : "";
}

export function buildMediaBindingOptions(product, metals = []) {
  const opts = [{ label: "Shared (all variants)", value: "" }];
  if (!product || typeof product !== "object") return opts;
  for (const m of product.productMetalComponents || []) {
    if (!m?._id) continue;
    opts.push({
      value: `metal:${m._id}`,
      label: formatVariantComponentRow(m, metals),
    });
  }
  return opts;
}

/** Inventory attach-to: variant component type labels only (no shared, no product code). */
export function buildInventoryVariantBindingOptions(product, metals = []) {
  if (!product || typeof product !== "object") return [];
  const opts = [];
  for (const m of product.productMetalComponents || []) {
    if (!m?._id) continue;
    opts.push({
      value: `metal:${m._id}`,
      label: formatVariantComponentRow(m, metals),
    });
  }
  return opts;
}

/**
 * Sets exactly one binding ref on payload (or all null for shared).
 */
export function applyMediaBindingToPayload(key, target) {
  target.productVariant = null;
  target.metalComponent = null;
  target.stoneComponent = null;
  target.diamondComponent = null;
  const k = (key || "").trim();
  if (!k) return;
  const idx = k.indexOf(":");
  if (idx === -1) return;
  const kind = k.slice(0, idx);
  const id = k.slice(idx + 1);
  if (!id) return;
  if (kind === "sku") target.productVariant = id;
  else if (kind === "metal") target.metalComponent = id;
}
