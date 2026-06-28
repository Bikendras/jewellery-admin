import ProductMetalComponents from "../models/productMetalComponents.model.js";
import ProductStoneComponents from "../models/productStoneComponents.model.js";
import ProductDiamondComponents from "../models/productDiamondComponents.model.js";
import ProductInventory from "../models/productInventory.model.js";
import ProductVariants from "../models/productVariants.model.js";
import OrderProducts from "../models/orderProducts.model.js";
import { resolveOrderLineImageUrl } from "./orderLineImage.js";

const COMPONENT_KINDS = new Set(["metal", "stone", "diamond"]);

function componentModelForKind(kind) {
  if (kind === "metal") return ProductMetalComponents;
  if (kind === "stone") return ProductStoneComponents;
  if (kind === "diamond") return ProductDiamondComponents;
  return null;
}

export function isComponentBindingKey(bindingKey) {
  const parsed = parseBindingKey(bindingKey);
  return Boolean(parsed && COMPONENT_KINDS.has(parsed.kind));
}

export function parseBindingKey(bindingKey) {
  if (!bindingKey || typeof bindingKey !== "string") return null;
  const idx = bindingKey.indexOf(":");
  if (idx === -1) return null;
  return { kind: bindingKey.slice(0, idx), id: bindingKey.slice(idx + 1) };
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

export async function getVariantIdsForProduct(productId) {
  if (!productId) return [];
  return ProductVariants.find({ product: productId }).distinct("_id");
}

function normalizeProductId(productId) {
  if (productId == null) return null;
  if (typeof productId === "object" && productId._id != null) {
    return productId._id;
  }
  return productId;
}

function netForBindingKey(netByKey, bindingKey) {
  const key = (bindingKey || "").trim();
  if (!key) return netByKey[""] || 0;
  if (netByKey[key] != null) return netByKey[key];
  const target = key.toLowerCase();
  for (const [k, v] of Object.entries(netByKey)) {
    if (String(k).trim().toLowerCase() === target) return v;
  }
  return 0;
}

function sumOrderDrQtyForBinding(allTxs, bindingKey) {
  const key = (bindingKey || "").trim();
  return (allTxs || [])
    .filter(
      (tx) =>
        tx.transactionType === "dr" &&
        String(tx.inventoryBindingKey || "").trim() === key &&
        tx.orderId != null,
    )
    .reduce((s, tx) => s + (Number(tx.quantity) || 0), 0);
}

/**
 * Qty at create (componentQty). Legacy orders once decremented this field directly;
 * restore baseline when it was zeroed but order ledger dr rows still exist.
 */
function resolveComponentBaseQty(row, bindingKey, allTxs) {
  let base = Number(row?.componentQty) || 0;
  const orderDrQty = sumOrderDrQtyForBinding(allTxs, bindingKey);
  if (base === 0 && orderDrQty > 0) {
    base = orderDrQty;
  }
  return base;
}

/** Persist restored create-qty when legacy order fulfillment zeroed componentQty. */
async function repairAndResolveComponentBaseQty(row, bindingKey, allTxs, Model) {
  let base = Number(row?.componentQty) || 0;
  const orderDrQty = sumOrderDrQtyForBinding(allTxs, bindingKey);
  if (base === 0 && orderDrQty > 0) {
    await Model.updateOne(
      { _id: row._id },
      { $set: { componentQty: orderDrQty } },
    );
    base = orderDrQty;
  }
  return base;
}

async function loadInventoryTxsForProduct(productId) {
  const pid = normalizeProductId(productId);
  if (!pid) return [];
  const variantIds = await getVariantIdsForProduct(pid);
  if (!variantIds.length) return [];
  return ProductInventory.find({ variant: { $in: variantIds } }).lean();
}

/** One-time fix when legacy orders zeroed componentQty but ledger rows remain. */
export async function repairLegacyMetalBaselines(productId) {
  const pid = normalizeProductId(productId);
  if (!pid) return;
  const metals = await ProductMetalComponents.find({ product: pid }).lean();
  if (!metals.length) return;
  const txs = await loadInventoryTxsForProduct(pid);
  for (const m of metals) {
    await repairAndResolveComponentBaseQty(m, `metal:${m._id}`, txs, ProductMetalComponents);
  }
}

/**
 * Storefront list stock: in stock when any SKU variant has qty > 0 or any metal
 * finish row has available inventory (componentQty + inventory net).
 */
export async function computePublicInStockForProducts(productIds) {
  const map = {};
  if (!productIds?.length) return map;

  const idList = productIds
    .map((id) => (id != null ? String(id) : ""))
    .filter(Boolean);
  if (!idList.length) return map;

  const withVariantQty = await ProductVariants.find({
    product: { $in: idList },
    quantity: { $gt: 0 },
  }).distinct("product");

  for (const pid of withVariantQty) {
    map[String(pid)] = true;
  }

  const needMetalCheck = idList.filter((id) => !map[id]);
  if (!needMetalCheck.length) {
    for (const id of idList) {
      if (map[id] == null) map[id] = false;
    }
    return map;
  }

  const metals = await ProductMetalComponents.find({
    product: { $in: needMetalCheck },
  }).lean();

  if (!metals.length) {
    for (const id of idList) {
      if (map[id] == null) map[id] = false;
    }
    return map;
  }

  const allVariants = await ProductVariants.find({
    product: { $in: needMetalCheck },
  })
    .select("_id product")
    .lean();

  const variantIds = allVariants.map((v) => v._id);
  const txs =
    variantIds.length > 0
      ? await ProductInventory.find({ variant: { $in: variantIds } }).lean()
      : [];

  const variantsByProduct = {};
  for (const v of allVariants) {
    const k = String(v.product);
    if (!variantsByProduct[k]) variantsByProduct[k] = [];
    variantsByProduct[k].push(String(v._id));
  }

  const metalsByProduct = {};
  for (const m of metals) {
    const k = String(m.product);
    if (!metalsByProduct[k]) metalsByProduct[k] = [];
    metalsByProduct[k].push(m);
  }

  for (const pid of needMetalCheck) {
    const productMetals = metalsByProduct[pid] || [];
    if (!productMetals.length) {
      map[pid] = false;
      continue;
    }

    const vIdSet = new Set(variantsByProduct[pid] || []);
    const productTxs = txs.filter((tx) => {
      const vid =
        tx.variant != null && typeof tx.variant === "object"
          ? String(tx.variant._id ?? tx.variant)
          : String(tx.variant);
      return vIdSet.has(vid);
    });
    const netByKey = netInventoryByBindingKey(productTxs);

    let any = false;
    for (const m of productMetals) {
      const key = `metal:${m._id}`;
      const base = resolveComponentBaseQty(m, key, productTxs);
      const qty = Math.max(0, base + netForBindingKey(netByKey, key));
      if (qty > 0) {
        any = true;
        break;
      }
    }
    map[pid] = any;
  }

  for (const id of idList) {
    if (map[id] == null) map[id] = false;
  }
  return map;
}

/** Available pieces for a metal/stone/diamond row (componentQty + inventory net). */
export async function getAvailableQtyForBinding(productId, bindingKey) {
  const parsed = parseBindingKey(bindingKey);
  if (!parsed) return null;

  const pid = normalizeProductId(productId);
  const key = (bindingKey || "").trim();
  const allTxs = await loadInventoryTxsForProduct(pid);
  const netByKey = netInventoryByBindingKey(allTxs);
  const net = netForBindingKey(netByKey, key);

  if (parsed.kind === "sku") {
    const row = await ProductVariants.findById(parsed.id).select("quantity product").lean();
    if (!row) return 0;
    if (pid && row.product && String(row.product) !== String(pid)) return 0;
    const base = Number(row.quantity) || 0;
    return Math.max(0, base + net);
  }

  if (!COMPONENT_KINDS.has(parsed.kind)) return null;

  const Model = componentModelForKind(parsed.kind);
  const row = pid
    ? await Model.findOne({ _id: parsed.id, product: pid }).lean()
    : await Model.findById(parsed.id).lean();
  if (!row) return 0;

  const base = await repairAndResolveComponentBaseQty(row, key, allTxs, Model);
  return Math.max(0, base + net);
}

/** Uses componentQty + inventory ledger (same rules as admin add/remove). */
export async function computeTotalSellableQty(productId, product, variants = []) {
  const metals = product?.productMetalComponents;
  if (Array.isArray(metals) && metals.length > 0 && productId) {
    const variantIds = await getVariantIdsForProduct(productId);
    const txs =
      variantIds.length > 0
        ? await ProductInventory.find({ variant: { $in: variantIds } }).lean()
        : [];
    const netByKey = netInventoryByBindingKey(txs);
    let total = 0;
    for (const m of metals) {
      if (!m?._id) continue;
      const key = `metal:${m._id}`;
      const base = await repairAndResolveComponentBaseQty(
        m,
        key,
        txs,
        ProductMetalComponents,
      );
      total += Math.max(0, base + netForBindingKey(netByKey, key));
    }
    return total;
  }
  const rows = Array.isArray(variants) ? variants : [];
  return rows.reduce((s, v) => s + (Number(v?.quantity) || 0), 0);
}

function usesBindingLedger(bindingKey) {
  const parsed = parseBindingKey(bindingKey);
  return Boolean(
    parsed &&
      (COMPONENT_KINDS.has(parsed.kind) || parsed.kind === "sku"),
  );
}

function refLabelDoc(x) {
  if (!x || typeof x !== "object") return "";
  return x.name || x.title || x.value || "";
}

function formatMetalComponentLabel(m) {
  if (!m || typeof m !== "object") return "";
  const mt = refLabelDoc(m.metalType);
  const mp = refLabelDoc(m.metalPurity);
  const mc = refLabelDoc(m.metalColor);
  const left = mt && mp ? `${mt} (${mp})` : mt || mp;
  const right = [left, mc].filter(Boolean).join(" · ");
  return right ? right.replace(/^Metal — /, "") : mc || mt || mp || "Metal finish";
}

/** Batch-resolve binding labels (metal / stone / diamond keys). */
export async function loadInventoryBindingLabels(bindingKeys) {
  const map = new Map();
  const keys = [
    ...new Set(
      (bindingKeys || []).map((key) => String(key || "").trim()).filter(Boolean),
    ),
  ];
  if (!keys.length) return map;

  const metalIds = [];
  const stoneIds = [];
  for (const key of keys) {
    const parsed = parseBindingKey(key);
    if (!parsed) continue;
    if (parsed.kind === "metal") metalIds.push(parsed.id);
    else if (parsed.kind === "stone") stoneIds.push(parsed.id);
    else if (parsed.kind === "diamond") map.set(key, "Diamond");
  }

  const [metals, stones] = await Promise.all([
    metalIds.length
      ? ProductMetalComponents.find({ _id: { $in: metalIds } })
          .populate(["metalType", "metalPurity", "metalColor"])
          .lean()
      : [],
    stoneIds.length
      ? ProductStoneComponents.find({ _id: { $in: stoneIds } })
          .populate(["stoneType", "stoneColor"])
          .lean()
      : [],
  ]);

  const metalById = new Map(metals.map((m) => [String(m._id), m]));
  const stoneById = new Map(stones.map((s) => [String(s._id), s]));

  for (const key of keys) {
    if (map.has(key)) continue;
    const parsed = parseBindingKey(key);
    if (!parsed) {
      map.set(key, "");
      continue;
    }
    if (parsed.kind === "metal") {
      const m = metalById.get(String(parsed.id));
      if (!m) {
        map.set(key, "");
        continue;
      }
      const color = refLabelDoc(m.metalColor);
      map.set(key, color || formatMetalComponentLabel(m));
    } else if (parsed.kind === "stone") {
      const s = stoneById.get(String(parsed.id));
      if (!s) {
        map.set(key, "");
        continue;
      }
      const parts = [refLabelDoc(s.stoneType), refLabelDoc(s.stoneColor)].filter(Boolean);
      map.set(key, parts.length ? parts.join(" · ") : "Stone");
    } else {
      map.set(key, "");
    }
  }
  return map;
}

/** Human-readable finish name for checkout / orders (e.g. "White Gold"). */
export async function resolveInventoryBindingLabel(bindingKey) {
  const key = String(bindingKey || "").trim();
  const parsed = parseBindingKey(key);
  if (!parsed) return "";

  if (parsed.kind === "metal") {
    const m = await ProductMetalComponents.findById(parsed.id)
      .populate(["metalType", "metalPurity", "metalColor"])
      .lean();
    if (!m) return "";
    const color = refLabelDoc(m.metalColor);
    if (color) return color;
    return formatMetalComponentLabel(m);
  }

  if (parsed.kind === "stone") {
    const s = await ProductStoneComponents.findById(parsed.id)
      .populate(["stoneType", "stoneColor"])
      .lean();
    if (!s) return "";
    const parts = [refLabelDoc(s.stoneType), refLabelDoc(s.stoneColor)].filter(Boolean);
    return parts.length ? parts.join(" · ") : "Stone";
  }

  if (parsed.kind === "diamond") {
    return "Diamond";
  }

  return "";
}

/** Ensure each order line has finishLabel (for legacy rows saved before this field existed). */
export async function enrichOrderProductLines(products) {
  if (!Array.isArray(products)) return [];
  const out = [];
  for (const raw of products) {
    const p =
      raw && typeof raw === "object" && typeof raw.toObject === "function"
        ? raw.toObject()
        : { ...(raw || {}) };
    if (!p.finishLabel && p.inventoryBindingKey) {
      p.finishLabel = await resolveInventoryBindingLabel(p.inventoryBindingKey);
    }
    if (!p.lineImage) {
      p.lineImage = await resolveOrderLineImageUrl(p);
    }
    out.push(p);
  }
  return out;
}

/** Deduct stock for a fulfilled order line (binding ledger or legacy SKU qty). */
export async function deductStockForOrderLine({
  variantId,
  productId,
  bindingKey,
  qty,
  description,
  orderId,
  orderProductId,
}) {
  const qtyN = parseInt(qty, 10);
  if (!Number.isFinite(qtyN) || qtyN < 1) return false;

  const key = (bindingKey || "").trim();
  if (usesBindingLedger(key) && productId) {
    const available = await getAvailableQtyForBinding(productId, key);
    if (available == null || available < qtyN) return false;
    await new ProductInventory({
      variant: variantId,
      quantity: qtyN,
      date: new Date(),
      description: description || "Order",
      transactionType: "dr",
      inventoryBindingKey: key,
      orderId: orderId || undefined,
      orderProduct: orderProductId || undefined,
    }).save();
    return true;
  }

  const variant = await ProductVariants.findById(variantId).select("quantity").lean();
  const available = Number(variant?.quantity) || 0;
  if (available < qtyN) return false;

  await ProductVariants.updateOne(
    { _id: variantId },
    { $inc: { quantity: qtyN * -1 } },
  );
  await new ProductInventory({
    variant: variantId,
    quantity: qtyN,
    date: new Date(),
    description: description || "Order",
    transactionType: "dr",
    orderId: orderId || undefined,
    orderProduct: orderProductId || undefined,
  }).save();
  return true;
}

export async function restoreStockForOrderLine({
  variantId,
  productId,
  bindingKey,
  qty,
  description,
  orderId,
  orderProductId,
}) {
  const qtyN = parseInt(qty, 10);
  if (!Number.isFinite(qtyN) || qtyN < 1) return;

  const key = (bindingKey || "").trim();
  if (usesBindingLedger(key)) {
    await new ProductInventory({
      variant: variantId,
      quantity: qtyN,
      date: new Date(),
      description: description || "Return",
      transactionType: "cr",
      inventoryBindingKey: key,
      orderId: orderId || undefined,
      orderProduct: orderProductId || undefined,
    }).save();
    return;
  }

  await ProductVariants.updateOne(
    { _id: variantId },
    { $inc: { quantity: qtyN } },
  );
  await new ProductInventory({
    variant: variantId,
    quantity: qtyN,
    date: new Date(),
    description: description || "Return",
    transactionType: "cr",
    orderId: orderId || undefined,
    orderProduct: orderProductId || undefined,
  }).save();
}

export async function fulfillOrderInventory(orderId, orderNumber) {
  const rows = await OrderProducts.find({ order: orderId }).lean();
  for (const op of rows) {
    const qtyN = parseInt(op?.qty, 10);
    if (!Number.isFinite(qtyN) || qtyN < 1) {
      throw new Error(
        `Invalid qty for order line variant=${op?.variant} binding=${op?.inventoryBindingKey || ""}`
      );
    }

    const bindingKey = op?.inventoryBindingKey || "";
    if (usesBindingLedger(bindingKey) && op?.product) {
      const available = await getAvailableQtyForBinding(op.product, bindingKey);
      if (available == null || available < qtyN) {
        throw new Error(
          `Insufficient stock for order line variant=${op?.variant} binding=${bindingKey}`
        );
      }
      continue;
    }

    const variant = await ProductVariants.findById(op?.variant)
      .select("quantity")
      .lean();
    const available = Number(variant?.quantity) || 0;
    if (available < qtyN) {
      throw new Error(
        `Insufficient stock for order line variant=${op?.variant} binding=${bindingKey}`
      );
    }
  }
  for (const op of rows) {
    const ok = await deductStockForOrderLine({
      variantId: op.variant,
      productId: op.product,
      bindingKey: op.inventoryBindingKey || "",
      qty: op.qty,
      description: `Order - ${orderNumber || orderId}`,
      orderId,
      orderProductId: op._id,
    });
    if (!ok) {
      throw new Error(
        `Insufficient stock for order line variant=${op.variant} binding=${op.inventoryBindingKey || ""}`,
      );
    }
  }
}

export async function restoreOrderInventory(orderId, orderNumber) {
  const rows = await OrderProducts.find({ order: orderId }).lean();
  for (const op of rows) {
    await restoreStockForOrderLine({
      variantId: op.variant,
      productId: op.product,
      bindingKey: op.inventoryBindingKey || "",
      qty: op.qty,
      description: `Return - ${orderNumber || orderId}`,
      orderId,
      orderProductId: op._id,
    });
  }
}
