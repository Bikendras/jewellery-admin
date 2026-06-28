/**
 * Compute tax amount (Rs) from a taxable base and tax type definition.
 */
export function computeTaxAmount(baseAmount, taxType) {
  const base = Number(baseAmount) || 0;
  if (!taxType || base <= 0) return 0;
  const value = Number(taxType.defaultValue ?? taxType.taxValue ?? 0) || 0;
  if (value <= 0) return 0;
  const type = String(taxType.valueType ?? taxType.taxValueType ?? "percent")
    .trim()
    .toLowerCase();
  if (type === "fixed") return Math.round(value);
  return Math.round((base * value) / 100);
}

/** True when the SKU has an explicit tax type or rate configured in admin. */
export function variantHasTaxConfig(variant) {
  if (!variant || typeof variant !== "object") return false;
  if (variant.taxType != null && String(variant.taxType).trim() !== "") return true;
  const rate = Number(variant.taxValue);
  if (Number.isFinite(rate) && rate > 0) return true;
  const name = typeof variant.taxName === "string" ? variant.taxName.trim() : "";
  return name.length > 0;
}

export function resolveTaxMetaFromVariant(variant, settingsGstRate = 0) {
  return {
    valueType: variant?.taxValueType || "percent",
    taxValueType: variant?.taxValueType || "percent",
    taxValue: Number(variant?.taxValue ?? settingsGstRate) || 0,
    defaultValue: Number(variant?.taxValue ?? settingsGstRate) || 0,
    name: variant?.taxName,
  };
}

/**
 * Unit tax (Rs) for one SKU line. Prefer live calculation from tax % when configured;
 * stored gst is only used when it is a positive amount (saved from admin).
 */
export function resolveVariantUnitTax(variant, taxableBase, settingsGstRate = 0) {
  const stored = Number(variant?.gst);
  if (variantHasTaxConfig(variant)) {
    return computeTaxAmount(
      taxableBase,
      resolveTaxMetaFromVariant(variant, settingsGstRate),
    );
  }
  if (Number.isFinite(stored) && stored > 0) return Math.round(stored);
  const fallbackRate = Number(settingsGstRate) || 0;
  if (fallbackRate > 0) {
    return Math.round((Number(taxableBase) || 0) * (fallbackRate / 100));
  }
  return 0;
}

export function taxTypeLabel(taxType) {
  if (!taxType?.name) return "Tax";
  const value = Number(taxType.defaultValue ?? taxType.taxValue ?? 0) || 0;
  const type = String(taxType.valueType ?? taxType.taxValueType ?? "percent").toLowerCase();
  if (type === "fixed") return `${taxType.name} (₹${value})`;
  return `${taxType.name} (${value}%)`;
}
