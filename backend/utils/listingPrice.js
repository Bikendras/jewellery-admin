import productPrice from "./productPrice.js";

const { getMetalRowPriceDetails, getMetalRowPriceDetailsWithContext } = productPrice;

/**
 * Default metal row list prices with active offer applied (same rules as product detail).
 */
export async function resolveDefaultVariantListingWithOffer(variant, metalComponentId) {
  if (!variant?._id || !metalComponentId) {
    return { mrp: 0, sellingPrice: 0, offerPrice: 0 };
  }
  const { priceDetails } = await getMetalRowPriceDetails(variant, metalComponentId);
  return {
    mrp: Math.round(Number(priceDetails.mrp) || 0),
    sellingPrice: Math.round(
      Number(priceDetails.finalPrice) || Number(priceDetails.price) || 0,
    ),
    offerPrice: Math.round(Number(priceDetails.offerPrice) || 0),
  };
}

/**
 * Ensure exactly one metal component row is marked default (first row if none).
 */
export function ensureSingleDefaultMetalComponent(components) {
  const list = Array.isArray(components) ? [...components] : [];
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

function defaultMetalDetailRow(metalComponents, variantProduct) {
  const vp = variantProduct;
  if (!vp || typeof vp !== "object") return null;

  const components = ensureSingleDefaultMetalComponent(metalComponents || []);
  const defaultComp =
    components.find((c) => c?.isDefault) || components[0] || null;
  if (!defaultComp) return null;

  const metalDetails = Array.isArray(vp.metalDetails) ? vp.metalDetails : [];
  if (defaultComp._id) {
    const compId = String(defaultComp._id);
    const byComponent = metalDetails.find(
      (md) => md && String(md.component || md.component?._id) === compId,
    );
    if (byComponent) return byComponent;
  }

  const defaultIdx = components.findIndex((c) => c?.isDefault);
  const idx = defaultIdx >= 0 ? defaultIdx : 0;
  return metalDetails[idx] || null;
}

/**
 * Admin product list price: Final Price of the default variant row only (no making, no tax).
 */
export function computeListingGrandTotal(metalComponents, variantProduct) {
  const defaultMetal = defaultMetalDetailRow(metalComponents, variantProduct);
  return Math.round(Number(defaultMetal?.finalPrice) || 0);
}

/**
 * Default variant row prices for offers / coupons: M.R.P = row price, selling = row finalPrice.
 */
export function resolveDefaultVariantPrices(
  metalComponents,
  metalDetails,
  productFallback = null,
) {
  const md = Array.isArray(metalDetails) ? metalDetails : [];
  const comps = metalComponents || [];
  const sellingPrice = computeListingGrandTotal(comps, { metalDetails: md });
  const defaultMetal = defaultMetalDetailRow(comps, { metalDetails: md });
  const mrp = Math.round(Number(defaultMetal?.price) || 0);

  if (sellingPrice > 0 || mrp > 0) {
    return { mrp, sellingPrice };
  }

  const stored = productFallback?.listingGrandTotal;
  if (stored != null && Number(stored) >= 0) {
    const n = Number(stored);
    return { mrp: n, sellingPrice: n };
  }

  return { mrp: 0, sellingPrice: 0 };
}

/**
 * Resolve display price for product list (stored field or compute from metal detail rows).
 */
export function resolveProductListPrice(product, metalDetailsByVariantId = null) {
  const variants = product?.variant_products || [];
  const vp = variants[0];
  if (!vp) return 0;

  const components = product?.productMetalComponents || [];

  if (metalDetailsByVariantId && vp._id) {
    const metalDetails = metalDetailsByVariantId.get(String(vp._id));
    if (metalDetails?.length) {
      return computeListingGrandTotal(components, { ...vp, metalDetails });
    }
  }

  const stored = product?.listingGrandTotal;
  if (stored != null && Number(stored) >= 0) return Number(stored);

  return 0;
}

/** Batch-load metal detail rows keyed by variant id string. */
export async function loadMetalDetailsByVariantIds(variantIds, ProductVariantMetalDetails) {
  const map = new Map();
  const ids = (variantIds || []).filter(Boolean);
  if (!ids.length) return map;
  const rows = await ProductVariantMetalDetails.find({
    variant: { $in: ids },
  }).lean();
  for (const row of rows) {
    const vid = String(row.variant);
    if (!map.has(vid)) map.set(vid, []);
    map.get(vid).push(row);
  }
  return map;
}

export function resolveDefaultMetalComponentId(components) {
  const normalized = ensureSingleDefaultMetalComponent(components || []);
  const def = normalized.find((c) => c?.isDefault) || normalized[0];
  if (!def?._id) return null;
  return String(def._id);
}

function imageRowIsVideo(img) {
  const mt = String(img?.mimeType || "").toLowerCase();
  if (mt.includes("video")) return true;
  const path = String(img?.image || "").toLowerCase();
  return /\.(mp4|webm|mov|m4v|ogv)(\?|#|$)/i.test(path);
}

function sortImagesByOrder(images) {
  return [...(images || [])].sort(
    (a, b) => (Number(a?.order) || 0) - (Number(b?.order) || 0),
  );
}

function normImageMetalComponentId(img) {
  const mc = img?.metalComponent;
  if (mc == null || mc === "") return "";
  return typeof mc === "object" && mc._id != null
    ? String(mc._id)
    : String(mc);
}

/** Still (non-video) images tagged to one metal component row. */
function stillImagesForMetalComponent(allImages, componentId) {
  if (!componentId) return [];
  const id = String(componentId);
  return sortImagesByOrder(allImages).filter(
    (img) =>
      normImageMetalComponentId(img) === id &&
      img?.image &&
      !imageRowIsVideo(img),
  );
}

/**
 * Shop/card gallery: default variant 1st image, hover = 2nd on default row else 1st on another variant row.
 */
export function pickDefaultComponentListingImages(
  product,
  defaultComponentId,
  metalComponents = [],
) {
  const allImages = Array.isArray(product?.allImages) ? product.allImages : [];
  const defaultStill = stillImagesForMetalComponent(allImages, defaultComponentId);
  let primary = defaultStill[0]?.image || "";
  let hover = defaultStill[1]?.image || "";

  if (!primary) {
    primary = pickDefaultComponentFirstImagePath(product, defaultComponentId);
  }

  if (!hover && Array.isArray(metalComponents) && metalComponents.length) {
    for (const comp of metalComponents) {
      const cid = comp?._id != null ? String(comp._id) : "";
      if (!cid || cid === String(defaultComponentId || "")) continue;
      const otherStill = stillImagesForMetalComponent(allImages, cid);
      if (otherStill[0]?.image) {
        hover = otherStill[0].image;
        break;
      }
    }
  }

  if (hover && primary && hover === primary) hover = "";
  return { primary: primary || "", hover: hover || "" };
}

/** First still image tagged to the default metal component (or shared / SKU fallback). */
export function pickDefaultComponentFirstImagePath(product, defaultComponentId) {
  const images = Array.isArray(product?.allImages) ? product.allImages : [];
  const sortByOrder = (a, b) => (Number(a?.order) || 0) - (Number(b?.order) || 0);
  const normMc = (img) => {
    const mc = img?.metalComponent;
    if (mc == null || mc === "") return "";
    return typeof mc === "object" && mc._id != null
      ? String(mc._id)
      : String(mc);
  };
  const normVariant = (img) => {
    const pv = img?.productVariant;
    if (pv == null || pv === "") return "";
    return typeof pv === "object" && pv._id != null
      ? String(pv._id)
      : String(pv);
  };

  if (defaultComponentId) {
    const tagged = images
      .filter((img) => normMc(img) === String(defaultComponentId))
      .sort(sortByOrder);
    const still = tagged.find((img) => img?.image && !imageRowIsVideo(img));
    if (still?.image) return still.image;
  }

  const vp = Array.isArray(product?.variant_products)
    ? product.variant_products[0]
    : null;
  const vid = vp?._id != null ? String(vp._id) : "";
  if (vid) {
    const skuTagged = images
      .filter((img) => normVariant(img) === vid)
      .sort(sortByOrder);
    const still = skuTagged.find((img) => img?.image && !imageRowIsVideo(img));
    if (still?.image) return still.image;
  }

  const shared = images
    .filter((img) => !normMc(img) && !normVariant(img))
    .sort(sortByOrder);
  const firstShared = shared.find((img) => img?.image && !imageRowIsVideo(img));
  if (firstShared?.image) return firstShared.image;

  const any = [...images]
    .sort(sortByOrder)
    .find((img) => img?.image && !imageRowIsVideo(img));
  return any?.image || "";
}

/**
 * Storefront/admin best-seller rows: default variant final price + first image for that variant.
 */
export async function enrichProductForBestSellerDisplay(
  product,
  { ProductMetalComponents, ProductVariantMetalDetails },
) {
  if (!product) return product;
  const plain = product.toObject ? product.toObject() : { ...product };
  const vp = Array.isArray(plain.variant_products)
    ? plain.variant_products[0]
    : null;

  let components = plain.productMetalComponents;
  if (!Array.isArray(components) || !components.length) {
    components = await ProductMetalComponents.find({ product: plain._id })
      .sort({ createdAt: 1 })
      .lean();
  }
  plain.productMetalComponents = components;

  let metalDetails = [];
  if (vp?._id) {
    const metalDetailsByVariantId = await loadMetalDetailsByVariantIds(
      [vp._id],
      ProductVariantMetalDetails,
    );
    metalDetails = metalDetailsByVariantId.get(String(vp._id)) || [];
    plain.listingGrandTotal = resolveProductListPrice(
      plain,
      metalDetailsByVariantId,
    );
  } else {
    plain.listingGrandTotal =
      plain.listingGrandTotal != null ? Number(plain.listingGrandTotal) : 0;
  }

  const defaultCompId = resolveDefaultMetalComponentId(components);
  plain.defaultMetalComponentId = defaultCompId;
  const { primary, hover } = pickDefaultComponentListingImages(
    plain,
    defaultCompId,
    components,
  );
  plain.defaultListingImage = primary;
  plain.defaultListingHoverImage = hover;
  if (vp?._id && defaultCompId) {
    const prices = await resolveDefaultVariantListingWithOffer(vp, defaultCompId);
    plain.listingSellingPrice =
      prices.sellingPrice > 0 ? prices.sellingPrice : plain.listingGrandTotal;
    plain.listingGrandTotal =
      prices.offerPrice > 0
        ? prices.offerPrice
        : prices.sellingPrice > 0
          ? prices.sellingPrice
          : plain.listingGrandTotal;
    plain.listingMrp = prices.mrp > 0 ? prices.mrp : resolveDefaultVariantPrices(components, metalDetails, plain).mrp;
  } else {
    const { mrp } = resolveDefaultVariantPrices(components, metalDetails, plain);
    plain.listingMrp = mrp;
  }
  return plain;
}

/**
 * Public shop listing: default metal final price + M.R.P + primary/hover images (batch).
 */
export async function enrichProductsForPublicShopListing(
  products,
  { ProductMetalComponents, ProductVariantMetalDetails },
) {
  if (!Array.isArray(products) || !products.length) return products;

  const productIds = products.map((p) => p?._id).filter(Boolean);
  const variantIds = products
    .map((p) => p?.variantProduct?._id)
    .filter(Boolean);

  const componentRows = await ProductMetalComponents.find({
    product: { $in: productIds },
  })
    .sort({ createdAt: 1 })
    .lean();

  const componentsByProduct = new Map();
  for (const row of componentRows) {
    const pid = String(row.product);
    if (!componentsByProduct.has(pid)) componentsByProduct.set(pid, []);
    componentsByProduct.get(pid).push(row);
  }

  const metalDetailsByVariantId = await loadMetalDetailsByVariantIds(
    variantIds,
    ProductVariantMetalDetails,
  );

  return Promise.all(
    products.map(async (p) => {
      const components = ensureSingleDefaultMetalComponent(
        componentsByProduct.get(String(p._id)) || [],
      );
      const vp = p.variantProduct;
      const vid = vp?._id != null ? String(vp._id) : "";
      const metalDetails = vid ? metalDetailsByVariantId.get(vid) || [] : [];
      const defaultCompId = resolveDefaultMetalComponentId(components);
      const { mrp, sellingPrice } = resolveDefaultVariantPrices(
        components,
        metalDetails,
        p,
      );
      let listingGrandTotal =
        sellingPrice > 0
          ? sellingPrice
          : p.listingGrandTotal != null
            ? Number(p.listingGrandTotal)
            : 0;
      let listingSellingPrice = listingGrandTotal;
      let listingMrp = mrp;
      if (vp?._id && defaultCompId) {
        const prices = await resolveDefaultVariantListingWithOffer(vp, defaultCompId);
        listingSellingPrice =
          prices.sellingPrice > 0 ? prices.sellingPrice : listingGrandTotal;
        listingGrandTotal =
          prices.offerPrice > 0
            ? prices.offerPrice
            : listingSellingPrice;
        listingMrp = prices.mrp > 0 ? prices.mrp : mrp;
      }
      const { primary, hover } = pickDefaultComponentListingImages(
        { ...p, variant_products: vp ? [vp] : [] },
        defaultCompId,
        components,
      );

      return {
        ...p,
        productMetalComponents: components,
        listingGrandTotal,
        listingSellingPrice,
        listingMrp,
        defaultMetalComponentId: defaultCompId,
        defaultListingImage: primary,
        defaultListingHoverImage: hover,
      };
    }),
  );
}

/**
 * Wishlist row: default metal line final price + first image only (no making/tax, no all-SKU images).
 */
export async function applyWishlistVariantDisplay(
  entry,
  variant,
  metalComponentId,
  ProductVariantMetalDetailsModel,
  metalComponents = null,
) {
  if (!entry || !variant?._id || !metalComponentId) return false;

  const metalDetails = await ProductVariantMetalDetailsModel.find({
    variant: variant._id,
  }).lean();

  let row = metalDetails.find(
    (md) => md && String(md.component || md.component?._id) === String(metalComponentId),
  );
  if (!row && metalDetails.length) {
    const comps = ensureSingleDefaultMetalComponent(metalComponents || []);
    const defaultIdx = comps.findIndex(
      (c) => String(c?._id) === String(metalComponentId),
    );
    const idx = defaultIdx >= 0 ? defaultIdx : 0;
    row = metalDetails[idx];
  }

  const { priceDetails, offerDetails } = await getMetalRowPriceDetails(
    variant,
    metalComponentId,
  );
  let finalPrice = Math.round(Number(priceDetails.offerPrice) || 0);
  let sellingBeforeOffer = Math.round(
    Number(priceDetails.finalPrice) || Number(priceDetails.price) || 0,
  );
  let mrp = Math.round(Number(priceDetails.mrp) || 0);
  if (finalPrice <= 0 && Array.isArray(metalComponents) && metalComponents.length) {
    finalPrice = computeListingGrandTotal(metalComponents, {
      metalDetails,
      variant_products: [variant],
    });
    sellingBeforeOffer = finalPrice;
    const defaultMetal = defaultMetalDetailRow(metalComponents, { metalDetails });
    mrp = Math.round(Number(defaultMetal?.price) || finalPrice);
  } else if (sellingBeforeOffer <= 0) {
    sellingBeforeOffer = finalPrice;
  }
  const prod = entry.product && typeof entry.product === "object" ? entry.product : {};
  const imagePath = pickDefaultComponentFirstImagePath(
    { ...prod, variant_products: [variant] },
    String(metalComponentId),
  );

  entry.priceDetails = {
    finalPrice: sellingBeforeOffer,
    price: sellingBeforeOffer,
    mrp,
    offerPrice: finalPrice,
    listedPrice: mrp,
  };
  entry.offerDetails = offerDetails;
  entry.listingWishlistPrice = finalPrice;
  entry.wishlistMetalComponent = String(metalComponentId);
  entry.finalPrice = finalPrice;
  entry.price = finalPrice;
  entry.productImages = imagePath
    ? [{ image: imagePath, mimeType: "image/jpeg", order: 0 }]
    : [];

  return finalPrice > 0 || mrp > 0 || Boolean(imagePath);
}

/** Sync wishlist display using pre-loaded metal rows + shared price context. */
export function applyWishlistVariantDisplayCached(
  entry,
  variant,
  metalComponentId,
  metalDetails,
  metalComponents,
  priceCtx,
) {
  if (!entry || !variant?._id || !metalComponentId) return false;

  const metalDetailsRows = Array.isArray(metalDetails) ? metalDetails : [];
  let row = metalDetailsRows.find(
    (md) => md && String(md.component || md.component?._id) === String(metalComponentId),
  );
  if (!row && metalDetailsRows.length) {
    const comps = ensureSingleDefaultMetalComponent(metalComponents || []);
    const defaultIdx = comps.findIndex(
      (c) => String(c?._id) === String(metalComponentId),
    );
    const idx = defaultIdx >= 0 ? defaultIdx : 0;
    row = metalDetailsRows[idx];
  }

  const { priceDetails, offerDetails } = getMetalRowPriceDetailsWithContext(
    variant,
    metalComponentId,
    priceCtx,
    metalDetailsRows,
  );
  let finalPrice = Math.round(Number(priceDetails.offerPrice) || 0);
  let sellingBeforeOffer = Math.round(
    Number(priceDetails.finalPrice) || Number(priceDetails.price) || 0,
  );
  let mrp = Math.round(Number(priceDetails.mrp) || 0);
  if (finalPrice <= 0 && Array.isArray(metalComponents) && metalComponents.length) {
    finalPrice = computeListingGrandTotal(metalComponents, {
      metalDetails: metalDetailsRows,
      variant_products: [variant],
    });
    sellingBeforeOffer = finalPrice;
    const defaultMetal = defaultMetalDetailRow(metalComponents, { metalDetails: metalDetailsRows });
    mrp = Math.round(Number(defaultMetal?.price) || finalPrice);
  } else if (sellingBeforeOffer <= 0) {
    sellingBeforeOffer = finalPrice;
  }
  const prod = entry.product && typeof entry.product === "object" ? entry.product : {};
  const imagePath = pickDefaultComponentFirstImagePath(
    { ...prod, variant_products: [variant] },
    String(metalComponentId),
  );

  entry.priceDetails = {
    finalPrice: sellingBeforeOffer,
    price: sellingBeforeOffer,
    mrp,
    offerPrice: finalPrice,
    listedPrice: mrp,
  };
  entry.offerDetails = offerDetails;
  entry.listingWishlistPrice = finalPrice;
  entry.wishlistMetalComponent = String(metalComponentId);
  entry.finalPrice = finalPrice;
  entry.price = finalPrice;
  entry.productImages = imagePath
    ? [{ image: imagePath, mimeType: "image/jpeg", order: 0 }]
    : [];

  return finalPrice > 0 || mrp > 0 || Boolean(imagePath);
}

/** Apply default-variant M.R.P + selling price on variant-shaped docs (mutates). */
export function applyDefaultVariantPricesToRow(
  row,
  metalDetailsByVariantId,
  metalComponents,
) {
  if (!row || typeof row !== "object") return row;
  const vid = row._id != null ? String(row._id) : "";
  const md = vid ? metalDetailsByVariantId.get(vid) || [] : [];
  const comps = metalComponents || row.productMetalComponents || [];
  const product =
    row.product && typeof row.product === "object" ? row.product : null;
  const { mrp, sellingPrice } = resolveDefaultVariantPrices(comps, md, product);
  if (mrp > 0 || sellingPrice > 0) {
    row.price = mrp;
    row.finalPrice = sellingPrice;
    row.listingMrp = mrp;
    row.listingSellingPrice = sellingPrice;
  }
  return row;
}

export function productMatchesShopPriceRanges(listingGrandTotal, priceFilters) {
  const price = Number(listingGrandTotal) || 0;
  const ranges = Array.isArray(priceFilters) ? priceFilters : [];
  if (!ranges.length) return true;
  return ranges.some((range) => {
    const parts = String(range || "").split("-");
    const min = Number(parts[0]) || 0;
    const max = Number(parts[1]) || 0;
    if (max > 0) return price >= min && price <= max;
    return price >= min;
  });
}
