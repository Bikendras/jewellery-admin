/** Shared helpers for product variant component rows (admin). */

export const ARTIFICIAL_TYPE_VALUE = "__artificial__";

function refLabel(x) {
  if (!x || typeof x !== "object") return "";
  return x.name || x.title || x.value || "";
}

export function resolveTypeKey(metalTypeId, metals = []) {
  if (metalTypeId == null || metalTypeId === "") return "";
  if (String(metalTypeId) === ARTIFICIAL_TYPE_VALUE) return "Artificial";
  const m = (metals || []).find((x) => String(x._id) === String(metalTypeId));
  if (m && /^artificial$/i.test(String(m.name || ""))) return "Artificial";
  return m?.name || "";
}

export function isArtificialTypeKey(typeKey) {
  if (typeKey == null || typeKey === "") return false;
  if (String(typeKey) === ARTIFICIAL_TYPE_VALUE) return true;
  return String(typeKey).toLowerCase() === "artificial";
}

export function artificialRealForTypeKey(typeKey) {
  return isArtificialTypeKey(typeKey) ? "artificial" : "real";
}

/** Type dropdown: real metals from master + Artificial. */
export function buildTypeSelectOptions(metalsList = []) {
  const real = (metalsList || []).filter(
    (o) => !/^artificial$/i.test(String(o.label || "")),
  );
  const hasArtificial = real.some((o) =>
    /^artificial$/i.test(String(o.label || "")),
  );
  const opts = [...real];
  if (!hasArtificial) {
    opts.push({ label: "Artificial", value: ARTIFICIAL_TYPE_VALUE });
  }
  return opts;
}

/** Color options prefixed with product type, e.g. "Gold - Rose gold". */
export function buildColorOptionsForTypeLabel(typeLabel, metalColorList = []) {
  const prefix = typeLabel ? String(typeLabel).trim() : "";
  if (!prefix) return metalColorList || [];
  return (metalColorList || []).map((c) => ({
    label: `${prefix} - ${c.label}`,
    value: c.value,
  }));
}

export function colorNameFromRow(row, metalColorList = []) {
  if (!row) return "";
  if (row.metalColor && typeof row.metalColor === "object") {
    return refLabel(row.metalColor);
  }
  const id = row.metalColor;
  const hit = (metalColorList || []).find(
    (c) => String(c.value) === String(id),
  );
  return hit?.label || "";
}

/**
 * Display label: Type - Color (used in price, images, inventory).
 */
export function formatVariantComponentLabel(row, metals = [], metalColorList = []) {
  if (!row || typeof row !== "object") return "Variant";
  const typeLabel = resolveTypeKey(row.metalType, metals);
  const colorName = colorNameFromRow(row, metalColorList);
  if (typeLabel && colorName) return `${typeLabel} - ${colorName}`;
  return typeLabel || colorName || "Variant";
}

export function formatVariantComponentLabelWithExtras(
  row,
  metals = [],
  metalColorList = [],
) {
  let base = formatVariantComponentLabel(row, metals, metalColorList);
  const sz =
    row.componentSize != null ? String(row.componentSize).trim() : "";
  const qc =
    row.componentQty != null && row.componentQty !== ""
      ? Number(row.componentQty)
      : NaN;
  const parts = [];
  if (sz) parts.push(`size ${sz}`);
  if (Number.isFinite(qc) && qc > 0) parts.push(`qty ${qc}`);
  if (parts.length) base += ` — ${parts.join(", ")}`;
  return base;
}

/** Map loaded DB rows to form type value (Artificial sentinel). */
export function normalizeMetalTypeForForm(metalType, artificialReal, metals = []) {
  if (artificialReal === "artificial") {
    const id =
      metalType && typeof metalType === "object" ? metalType._id : metalType;
    if (!id) return ARTIFICIAL_TYPE_VALUE;
    const m = metals.find((x) => String(x._id) === String(id));
    if (m && /^artificial$/i.test(m.name)) return ARTIFICIAL_TYPE_VALUE;
    if (artificialReal === "artificial") return ARTIFICIAL_TYPE_VALUE;
  }
  if (metalType && typeof metalType === "object" && metalType._id != null) {
    return String(metalType._id);
  }
  return metalType != null ? String(metalType) : undefined;
}

/** Exactly one metal component row is default (first row if none selected). */
export function ensureSingleDefaultMetalComponent(rows) {
  const list = Array.isArray(rows) ? [...rows] : [];
  if (!list.length) return list;
  const defaultIndices = list
    .map((c, i) => (c && c.isDefault ? i : -1))
    .filter((i) => i >= 0);
  const defaultIdx =
    defaultIndices.length === 1 ? defaultIndices[0] : 0;
  return list.map((c, i) => ({
    ...c,
    isDefault: i === defaultIdx,
  }));
}

export function prepareMetalComponentsForSave(rows, metals = []) {
  const artificialMetal = (metals || []).find((m) =>
    /^artificial$/i.test(String(m.name || "")),
  );
  return (rows || []).map((row) => {
    if (!row || typeof row !== "object") return row;
    if (String(row.metalType) === ARTIFICIAL_TYPE_VALUE) {
      return {
        ...row,
        metalType: artificialMetal?._id || null,
        metalPurity: null,
      };
    }
    return row;
  });
}
