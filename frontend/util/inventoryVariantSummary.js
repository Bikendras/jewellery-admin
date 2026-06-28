import { buildMediaBindingOptions } from "./productImageBindings";

function componentQtyForBinding(product, bindingKey) {
  if (!bindingKey || !product) return null;
  const idx = bindingKey.indexOf(":");
  if (idx === -1) return null;
  const kind = bindingKey.slice(0, idx);
  const id = bindingKey.slice(idx + 1);
  if (kind === "metal") {
    const row = (product.productMetalComponents || []).find(
      (x) => String(x._id) === String(id),
    );
    return row != null ? Number(row.componentQty) || 0 : null;
  }
  if (kind === "stone") {
    const row = (product.productStoneComponents || []).find(
      (x) => String(x._id) === String(id),
    );
    return row != null ? Number(row.componentQty) || 0 : null;
  }
  if (kind === "diamond") {
    const row = (product.productDiamondComponents || []).find(
      (x) => String(x._id) === String(id),
    );
    return row != null ? Number(row.componentQty) || 0 : null;
  }
  return null;
}

function sumOrderDrQtyForBinding(transactions, bindingKey) {
  const key = (bindingKey || "").trim();
  return (transactions || [])
    .filter(
      (tx) =>
        tx.transactionType === "dr" &&
        String(tx.inventoryBindingKey || "").trim() === key &&
        tx.orderId != null,
    )
    .reduce((s, tx) => s + (Number(tx.quantity) || 0), 0);
}

function resolveCreateQtyForBinding(product, bindingKey, transactions) {
  const raw = componentQtyForBinding(product, bindingKey);
  if (raw == null) return null;
  let base = Number(raw) || 0;
  const orderDrQty = sumOrderDrQtyForBinding(transactions, bindingKey);
  if (base === 0 && orderDrQty > 0) {
    base = orderDrQty;
  }
  return base;
}

/** Net inventory added/removed per binding key from transaction log. */
export function netInventoryByBindingKey(transactions) {
  const net = {};
  for (const tx of transactions || []) {
    let key = tx.inventoryBindingKey;
    if (!key && tx.variant) {
      const vid =
        typeof tx.variant === "object" && tx.variant._id != null
          ? tx.variant._id
          : tx.variant;
      if (vid) key = `sku:${vid}`;
    }
    if (!key) key = "";
    const sign = tx.transactionType === "dr" ? -1 : 1;
    net[key] = (net[key] || 0) + sign * (Number(tx.quantity) || 0);
  }
  return net;
}

/**
 * Rows for "Variant stock" table: every Attach-to line on the product.
 * @param {object} product populated product from GET /products/:id
 * @param {object[]} variants ProductVariants for this product
 * @param {object[]} transactions ProductInventory rows
 */
export function buildInventoryVariantSummary(product, variants, transactions) {
  const netByKey = netInventoryByBindingKey(transactions);
  const skuById = {};
  for (const v of variants || []) {
    if (v?._id) skuById[String(v._id)] = v;
  }

  const rows = [];
  const opts = buildMediaBindingOptions(product);

  for (const opt of opts) {
    const key = opt.value ?? "";
    const kind = key ? key.split(":")[0] : "";
    const createQty = key
      ? resolveCreateQtyForBinding(product, key, transactions)
      : null;
    const inventoryNet = netByKey[key] ?? 0;
    let skuStock = null;
    if (kind === "sku") {
      const id = key.slice(4);
      skuStock = Number(skuById[id]?.quantity) || 0;
    }
    const totalQty =
      createQty != null
        ? Math.max(0, createQty + inventoryNet)
        : Math.max(0, inventoryNet + (skuStock || 0));

    rows.push({
      key: key || "shared",
      label: opt.label,
      createQty,
      inventoryNet,
      skuStock,
      totalQty,
    });
  }

  return rows;
}

export function sumListDisplayQuantity(product, variants, transactions) {
  const metalRows = product?.productMetalComponents;
  if (Array.isArray(metalRows) && metalRows.length > 0) {
    if (Array.isArray(transactions)) {
      return buildInventoryVariantSummary(product, variants, transactions).reduce(
        (s, row) => s + (Number(row.totalQty) || 0),
        0,
      );
    }
    if (product.sellableQuantity != null) {
      return Number(product.sellableQuantity) || 0;
    }
  }

  const groups = [metalRows];
  let componentSum = 0;
  let componentRows = 0;
  for (const arr of groups) {
    if (!Array.isArray(arr)) continue;
    for (const row of arr) {
      if (!row || typeof row !== "object") continue;
      componentRows += 1;
      componentSum += Number(row.componentQty) || 0;
    }
  }
  const stockSum = (variants || product?.variant_products || []).reduce(
    (s, v) => s + (Number(v?.quantity) || 0),
    0,
  );
  if (componentRows > 0) return componentSum + stockSum;
  return stockSum;
}
