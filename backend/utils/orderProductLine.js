import OrderProducts from "../models/orderProducts.model.js";
import { resolveInventoryBindingLabel } from "./metalComponentStock.js";
import computeOverallDiscountForLine from "./orderProductOverallDiscount.js";

/**
 * @param {object} product - basket line from buildBasket
 * @param {Function} priceDetailsForBasketLine - async (product) => { priceDetails, offerDetails }
 */
export async function saveOrderProductFromBasketLine(
  product,
  orderId,
  priceDetailsForBasketLine,
) {
  const { priceDetails, offerDetails } = await priceDetailsForBasketLine(product);
  const overalldiscount = computeOverallDiscountForLine(product, priceDetails);
  const inventoryBindingKey = String(product?.inventoryBindingKey || "").trim();
  const finishLabel = inventoryBindingKey
    ? await resolveInventoryBindingLabel(inventoryBindingKey)
    : "";

  return new OrderProducts({
    product: product.product_id,
    variant: product.selectedVariant,
    qty: product.qty,
    order: orderId,
    listedPrice: product.listedPrice,
    price: product.price,
    offerPrice: product.offerPrice,
    discount: product.discount || 0,
    overalldiscount,
    total: product.total ?? product.offerPrice * product.qty,
    gst: product.gst,
    taxName: product.taxName || "",
    taxValue: Number(product.taxValue ?? 0) || 0,
    taxValueType: product.taxValueType || "percent",
    offerDetails: offerDetails,
    inventoryBindingKey,
    finishLabel,
  }).save();
}
