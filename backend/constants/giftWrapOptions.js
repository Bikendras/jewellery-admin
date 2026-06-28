/** Fixed gift-wrap tiers (not admin-managed). */
export const GIFT_WRAP_OPTIONS = [
  { id: "classic", name: "Classic Gift Wrap", charge: 50 },
  { id: "premium", name: "Premium Gift Wrap", charge: 99 },
  { id: "luxury", name: "Luxury Gift Wrap", charge: 149 },
  { id: "festive", name: "Festive Gift Wrap", charge: 199 },
];

/** @deprecated Use option charge for `classic`. */
export const GIFT_WRAP_CHARGE = GIFT_WRAP_OPTIONS[0].charge;

const BY_ID = new Map(GIFT_WRAP_OPTIONS.map((o) => [o.id, o]));

export function getGiftWrapOption(type) {
  if (!type) return null;
  const id = String(type).trim().toLowerCase();
  return BY_ID.get(id) ?? null;
}

/**
 * Normalise gift-wrap flags for basket / order persistence.
 * @param {{ giftWrap?: boolean, giftWrapType?: string | null }} input
 */
export function resolveGiftWrap(input = {}) {
  const typeRaw =
    input.giftWrapType != null && String(input.giftWrapType).trim() !== ""
      ? String(input.giftWrapType).trim().toLowerCase()
      : "";
  const explicitOff = input.giftWrap === false && !typeRaw;
  const option = typeRaw ? getGiftWrapOption(typeRaw) : null;

  if (explicitOff || !option) {
    return {
      giftWrap: false,
      giftWrapType: "",
      giftWrapName: "",
      giftWrapCharge: 0,
    };
  }

  return {
    giftWrap: true,
    giftWrapType: option.id,
    giftWrapName: option.name,
    giftWrapCharge: option.charge,
  };
}
