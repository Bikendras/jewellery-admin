
function toNumber(v) {
  if (v == null || v === "") return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function fromPriceDetails(priceDetails, qty, couponPerUnit = 0) {
  if (!priceDetails || typeof priceDetails !== "object") return 0;
  const q = Math.max(1, Math.floor(Number(qty) || 1));
  const listed = parseFloat(priceDetails.listedPrice) || 0;
  const priceAfterVariant = parseFloat(priceDetails.price) || 0;
  const offerFinal = Math.round(parseFloat(priceDetails.offerPrice) || 0);
  const coupon = Math.max(0, toNumber(couponPerUnit)) * q;
  const offSelling = Math.max(0, listed - priceAfterVariant) * q;
  const offerPart = Math.max(0, priceAfterVariant - offerFinal) * q;
  return Math.round(offSelling + offerPart + coupon);
}

/**
 * @param {object} product - basket line from `buildBasket` / `applyCoupon`
 * @param {object|null} [priceDetails] - optional fallback when line fields are missing (legacy baskets)
 */
export function computeOverallDiscountForLine(product, priceDetails = null) {
  const qty = Math.max(1, Math.floor(Number(product?.qty) || 1));
  const couponPerUnit = toNumber(product?.discount);

  const listed = product?.listedPrice != null ? toNumber(product.listedPrice) : null;
  const priceVal = product?.price != null ? toNumber(product.price) : null;
  const offerVal = product?.offerPrice != null ? toNumber(product.offerPrice) : null;

  if (listed != null && priceVal != null && offerVal != null) {
    const offSelling = Math.max(0, listed - priceVal) * qty;
    const offerPart = Math.max(0, priceVal - offerVal) * qty;
    const couponPart = Math.max(0, couponPerUnit) * qty;
    return Math.round(offSelling + offerPart + couponPart);
  }

  if (priceDetails) {
    return fromPriceDetails(priceDetails, qty, couponPerUnit);
  }

  return 0;
}

export default computeOverallDiscountForLine;
