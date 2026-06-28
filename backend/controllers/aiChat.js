import axios from "axios";
import AiChatMessage from "../models/aiChatMessage.model.js";
import Products from "../models/products.model.js";
import ProductVariants from "../models/productVariants.model.js";
import Categories from "../models/categories.model.js";
import ProductMetalComponents from "../models/productMetalComponents.model.js";
import ProductStoneComponents from "../models/productStoneComponents.model.js";
import ProductOffers from "../models/productOffers.model.js";
import ProductOfferList from "../models/productOfferList.model.js";

function getEnvString(name, fallback = "") {
  const v = process.env[name];
  if (typeof v === "string" && v.trim()) return v.trim();
  return fallback;
}

function safeTrimMessage(v) {
  if (typeof v !== "string") return "";
  return v.trim();
}

function detectUserLanguage(text) {
  if (typeof text !== "string") return "en";
  // If user typed in Devanagari, treat as Hindi.
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  const t = text.toLowerCase();

  const hiHints = new Set([
    "kya",
    "kaise",
    "kaisi",
    "kyu",
    "kyon",
    "kab",
    "kahan",
    "kitna",
    "kitne",
    "ka",
    "ki",
    "ke",
    "ko",
    "se",
    "me",
    "mein",
    "mera",
    "meri",
    "mere",
    "aap",
    "tum",
    "apna",
    "apni",
    "hai",
    "hain",
    "tha",
    "thi",
    "hoga",
    "hogi",
    "honge",
    "karo",
    "kare",
    "karna",
    "karke",
    "karoge",
    "karungi",
    "batao",
    "bataye",
    "chahiye",
    "please", // often used in Hinglish sentences; weighted with other hints
    "bhai",
    "sir",
    "madam",
    "din",
    "rupaye",
    "rupees",
  ]);

  const enHints = new Set([
    "what",
    "how",
    "when",
    "where",
    "which",
    "why",
    "please",
    "price",
    "product",
    "order",
    "delivery",
    "return",
    "refund",
    "payment",
    "coupon",
    "discount",
    "offers",
  ]);

  const tokens =
    t
      .replace(/[^a-z0-9\s]+/g, " ")
      .split(/\s+/)
      .map((w) => w.trim())
      .filter(Boolean) || [];

  let hiScore = 0;
  let enScore = 0;
  for (const w of tokens) {
    if (hiHints.has(w)) hiScore += w === "please" ? 0.25 : 1;
    if (enHints.has(w)) enScore += w === "please" ? 0.25 : 1;
  }

  if (/\bhindi\b/.test(t)) return "hi";
  if (hiScore >= 2) return "hi";
  if (hiScore >= 1 && enScore <= 1) return "hi";

  return "en";
}

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeGeminiModelName(input) {
  const raw = String(input || "").trim();
  if (!raw) return "";
  const s = raw.toLowerCase().replace(/_/g, "-").replace(/\s+/g, "-");
  if (s.startsWith("gemini-")) return s;
  if (/^\d/.test(s)) return `gemini-${s}`;
  const compact = s.replace(/[^a-z0-9.-]+/g, "");
  if (compact.startsWith("gemini")) {
    const rest = compact.replace(/^gemini/, "");
    return rest ? `gemini-${rest.replace(/^\-+/, "")}` : "gemini-2.5-flash";
  }
  return s;
}

function parseFallbackModels() {
  const raw = getEnvString("GEMINI_FALLBACK_MODELS", "");
  if (!raw) return [];
  return raw
    .split(",")
    .map((m) => normalizeGeminiModelName(m))
    .map((m) => m.trim())
    .filter(Boolean);
}

function looksLikeProductCode(s) {
  const t = String(s || "").trim();
  return /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z0-9][A-Za-z0-9_-]{3,24}$/.test(t);
}

function extractPossibleCodes(message) {
  if (typeof message !== "string") return [];
  const tokens = message
    .replace(/[^\w-]+/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const codes = tokens.filter((t) => looksLikeProductCode(t));
  return Array.from(new Set(codes)).slice(0, 3);
}

function extractQuotedPhrases(message) {
  if (typeof message !== "string") return [];
  const phrases = [];
  const rx = /"([^"]{2,80})"/g;
  let m;
  while ((m = rx.exec(message)) !== null) {
    const phrase = safeTrimMessage(m[1]);
    if (phrase) phrases.push(phrase);
  }
  return Array.from(new Set(phrases)).slice(0, 3);
}

function buildLooseSearchString(message) {
  const raw = safeTrimMessage(message).toLowerCase();
  if (!raw) return "";
  // Remove punctuation, keep words, drop common filler words.
  const stop = new Set([
    "please",
    "plz",
    "give",
    "me",
    "price",
    "pricing",
    "rate",
    "cost",
    "tell",
    "show",
    "of",
    "for",
    "a",
    "an",
    "the",
    "in",
    "on",
    "and",
    "or",
    "to",
    "my",
    "your",
    "ka",
    "ki",
    "ke",
    "hai",
    "kya",
    "batao",
  ]);
  const words = raw
    .replace(/[^\w\s-]+/g, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w && w.length >= 2 && !stop.has(w));
  return Array.from(new Set(words)).slice(0, 8).join(" ");
}

function parsePriceRange(message) {
  const text = String(message || "").toLowerCase();
  const normalized = text.replace(/,/g, "");
  const nums =
    normalized
      .match(/\d{1,9}/g)
      ?.map((n) => Number(n))
      .filter((n) => Number.isFinite(n)) || [];

  if (nums.length >= 2) {
    const min = Math.min(nums[0], nums[1]);
    const max = Math.max(nums[0], nums[1]);
    return { min, max };
  }
  if (nums.length === 1) {
    const n = nums[0];
    if (/(under|below|less\s+than|max|upto|up\s*to)/.test(normalized)) return { min: 0, max: n };
    if (/(above|over|greater\s+than|min)/.test(normalized)) return { min: n, max: null };
  }
  return null;
}

function detectCategoryHint(message) {
  const text = String(message || "").toLowerCase();
  if (/\bring(s)?\b/.test(text)) return "rings";
  if (/\bnecklace(s)?\b/.test(text)) return "necklaces";
  if (/\bearring(s)?\b/.test(text)) return "earrings";
  if (/\bbracelet(s)?\b/.test(text)) return "bracelets";
  return null;
}

function isExplicitListRequest(message) {
  const text = String(message || "").toLowerCase();
  return /(\blist\b|\bshow\s+me\b|\btop\b|\brange\b|\bbetween\b|\bfrom\b|\bto\b|\bunder\b|\bbelow\b|\bover\b|\babove\b)/.test(
    text
  );
}

function isOffersListRequest(message) {
  const text = String(message || "").toLowerCase();
  return /(\boffer(s)?\b|\bdiscount(s)?\b|\bdeals?\b|\bsale\b|chal\s+rahe|chal\s+rahi|offer\s+chal|discount\s+chal|kis\s+kis\s+products|unki\s+list)/.test(
    text
  );
}

function isCertificateRequest(message) {
  const text = String(message || "").toLowerCase();
  return /(\bcertificate\b|\bcertification\b|\bhallmark\b|\bbis\b|\big(i|g)\b|\bgia\b)/.test(text);
}

async function fetchProductCertificateLinks({ codes, phrases }) {
  const code = Array.isArray(codes) && codes.length ? String(codes[0]).trim() : "";
  const phrase = Array.isArray(phrases) && phrases.length ? String(phrases[0]).trim() : "";

  let productDoc = null;
  let via = null;

  if (code) {
    const v = await ProductVariants.findOne(
      { productCode: code },
      { _id: 1, productCode: 1, product: 1 }
    )
      .populate({
        path: "product",
        select: { _id: 1, productName: 1, certificateImage: 1, description_certificate: 1, certifications: 1 },
        populate: { path: "certifications", select: { _id: 1, name: 1, image: 1, description: 1 } },
      })
      .lean();
    if (v?.product) {
      productDoc = v.product;
      via = { type: "code", value: code };
    }
  }

  if (!productDoc && phrase) {
    const rx = new RegExp(`\\b${escapeRegex(phrase)}\\b`, "i");
    const p = await Products.findOne(
      { isDeleted: { $ne: true }, productName: { $regex: rx } },
      { _id: 1, productName: 1, certificateImage: 1, description_certificate: 1, certifications: 1 }
    )
      .populate({ path: "certifications", select: { _id: 1, name: 1, image: 1, description: 1 } })
      .lean();
    if (p) {
      productDoc = p;
      via = { type: "name", value: phrase };
    }
  }

  if (!productDoc) return { product: null, links: [], via: null };

  const links = [];
  const add = (u) => {
    const s = String(u || "").trim();
    if (!s) return;
    if (!/^https?:\/\//i.test(s)) return;
    links.push(s);
  };

  add(productDoc.certificateImage);
  if (Array.isArray(productDoc.certifications)) {
    for (const c of productDoc.certifications) add(c?.image);
  }

  // de-dupe
  const uniq = Array.from(new Set(links));
  return { product: productDoc, links: uniq, via };
}

function formatCertificateAnswer({ lang, product, links, via }) {
  const name = product?.productName || "Product";
  const header =
    lang === "hi"
      ? `${name} ka certificate:`
      : `Certificate for ${name}:`;

  if (!Array.isArray(links) || links.length === 0) {
    return lang === "hi"
      ? `${header}\n\nIs product ka certificate URL abhi available nahi hai. Aap product code/name confirm karke try karein, ya support se contact karein.`
      : `${header}\n\nNo certificate URL is available for this product right now. Please confirm the product code/name and try again, or contact support.`;
  }

  const lines = links.map((u, i) => `${i + 1}. ${u}`).join("\n");
  const note =
    lang === "hi"
      ? "Note: Link par click karne se certificate new tab me open hona chahiye."
      : "Note: Clicking the link should open the certificate in a new tab.";
  const src =
    via?.type === "code"
      ? lang === "hi"
        ? `\n\n(Matched by product code: ${via.value})`
        : `\n\n(Matched by product code: ${via.value})`
      : via?.type === "name"
        ? lang === "hi"
          ? `\n\n(Matched by product name: ${via.value})`
          : `\n\n(Matched by product name: ${via.value})`
        : "";
  return `${header}\n\n${lines}\n\n${note}${src}`;
}

async function fetchActiveOfferProducts({ limit = 20 }) {
  const now = new Date();
  const offers = await ProductOffers.find(
    {
      "offerPeriod.0": { $lte: now },
      "offerPeriod.1": { $gte: now },
    },
    { _id: 1, name: 1, offerPeriod: 1, display: 1, defaultDiscount: 1 }
  )
    .limit(20)
    .lean();

  if (!offers.length) return [];
  const offerIds = offers.map((o) => o._id);

  const items = await ProductOfferList.find(
    { offer: { $in: offerIds } },
    { offer: 1, variant: 1, offerPercent: 1, offerValue: 1 }
  )
    .limit(2000)
    .populate({
      path: "variant",
      select: { _id: 1, productCode: 1, price: 1, finalPrice: 1, grandTotal: 1, priceDetails: 1, product: 1 },
      populate: { path: "product", select: { _id: 1, productName: 1, categories_id: 1, styleNo: 1 } },
    })
    .lean();

  const offerMap = new Map(offers.map((o) => [String(o._id), o]));

  const results = [];
  for (const it of items) {
    const v = it?.variant;
    const p = v?.product;
    if (!v || !p) continue;

    const offer = offerMap.get(String(it.offer));
    const selling =
      v?.priceDetails?.grandTotal ?? v?.grandTotal ?? v?.finalPrice ?? v?.price ?? null;

    results.push({
      offerName: offer?.name || null,
      productName: p?.productName || null,
      styleNo: p?.styleNo || null,
      productCode: v?.productCode || null,
      offerPercent: typeof it.offerPercent === "number" ? it.offerPercent : null,
      offerValue: typeof it.offerValue === "number" ? it.offerValue : null,
      price: selling != null ? Number(selling) : null,
      currency: "INR",
    });
  }

  const seen = new Set();
  const deduped = [];
  for (const r of results) {
    const key = r.productCode || `${r.productName}::${r.styleNo}`;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push(r);
    if (deduped.length >= limit) break;
  }

  return deduped;
}

function formatOffersListAnswer({ lang, offers }) {
  if (!Array.isArray(offers) || offers.length === 0) {
    return lang === "hi"
      ? "Abhi koi active discount/offer list me available nahi dikh raha. Aap Shop page par latest offers check kar sakte hain."
      : "No active discounts/offers are available right now. You can check the Shop page for the latest offers.";
  }

  if (lang === "hi") {
    const lines = [
      "Abhi active discounts/offers wale kuch products (sample list):",
      "",
      ...offers.map((o, idx) => {
        const pct = o.offerPercent != null ? `${o.offerPercent}% off` : null;
        const val = o.offerValue != null ? `₹${o.offerValue} off` : null;
        const off = pct || val || "Offer";
        const price = o.price != null ? `, Price: ₹${o.price}` : "";
        const code = o.productCode ? `Code: ${o.productCode}` : "Code: N/A";
        const name = o.productName || "Product";
        const offerName = o.offerName ? ` (${o.offerName})` : "";
        return `${idx + 1}. ${name}${offerName} — ${code}, ${off}${price}`;
      }),
      "",
      "Note: Final discount/price variant & checkout par depend kar sakta hai.",
    ];
    return lines.join("\n");
  }

  const lines = [
    "Here are some products with active discounts/offers (sample list):",
    "",
    ...offers.map((o, idx) => {
      const pct = o.offerPercent != null ? `${o.offerPercent}% off` : null;
      const val = o.offerValue != null ? `₹${o.offerValue} off` : null;
      const off = pct || val || "Offer";
      const price = o.price != null ? `, Price: ₹${o.price}` : "";
      const code = o.productCode ? `Code: ${o.productCode}` : "Code: N/A";
      const name = o.productName || "Product";
      const offerName = o.offerName ? ` (${o.offerName})` : "";
      return `${idx + 1}. ${name}${offerName} — ${code}, ${off}${price}`;
    }),
    "",
    "Note: Final discount/price may vary by variant and checkout conditions.",
  ];
  return lines.join("\n");
}

async function fetchProductsByCategoryAndPrice({ categoryHint, min, max, limit = 10 }) {
  const categoryRx = categoryHint ? new RegExp(escapeRegex(categoryHint), "i") : null;
  const categoryIds = categoryRx
    ? (await Categories.find({ title: { $regex: categoryRx } }, { _id: 1 }).limit(50).lean()).map((c) => c._id)
    : [];

  const productQuery = { isDeleted: { $ne: true } };
  if (categoryIds.length) productQuery.categories_id = { $in: categoryIds };

  const products = await Products.find(productQuery, { _id: 1, productName: 1, categories_id: 1, styleNo: 1 })
    .limit(5000)
    .lean();
  const productIds = products.map((p) => p._id);
  if (productIds.length === 0) return [];

  const priceQuery = { product: { $in: productIds } };
  if (min != null || max != null) {
    const range = {};
    if (min != null) range.$gte = min;
    if (max != null) range.$lte = max;
    priceQuery.$or = [
      { grandTotal: range },
      { "priceDetails.grandTotal": range },
      { finalPrice: range },
      { price: range },
    ];
  }

  const variants = await ProductVariants.find(
    priceQuery,
    { product: 1, productCode: 1, grandTotal: 1, finalPrice: 1, price: 1, priceDetails: 1 }
  )
    .sort({ grandTotal: 1 })
    .limit(2000)
    .lean();

  const cheapestByProduct = new Map();
  for (const v of variants) {
    const pid = String(v.product);
    const p = v?.priceDetails?.grandTotal ?? v?.grandTotal ?? v?.finalPrice ?? v?.price;
    if (p == null) continue;
    const existing = cheapestByProduct.get(pid);
    if (!existing || Number(p) < Number(existing.price)) {
      cheapestByProduct.set(pid, { productCode: v.productCode, price: Number(p) });
    }
  }

  const catMap = new Map(
    (await Categories.find({ _id: { $in: products.map((p) => p.categories_id).filter(Boolean) } }, { title: 1 }).lean()).map(
      (c) => [String(c._id), c.title]
    )
  );

  const result = [];
  for (const p of products) {
    const pick = cheapestByProduct.get(String(p._id));
    if (!pick) continue;
    result.push({
      id: String(p._id),
      name: p.productName,
      styleNo: p.styleNo || null,
      category: p.categories_id ? catMap.get(String(p.categories_id)) || null : null,
      productCode: pick.productCode,
      price: pick.price,
      currency: "INR",
    });
  }

  result.sort((a, b) => a.price - b.price);
  return result.slice(0, limit);
}

function formatSingleProductAnswer({ lang, product }) {
  const v0 = product?.variants?.[0];
  const code = v0?.productCode || "N/A";
  const price = v0?.price != null ? `₹${v0.price}` : "N/A";
  const category = product?.category ?? "-";
  const item = (product?.item || []).join(", ") || "-";
  const styleNo = product?.styleNo || "-";

  if (lang === "hi") {
    return [
      `Product: ${product?.name}`,
      `Code: ${code}`,
      `Category: ${category}`,
      `Item/Material: ${item}`,
      `Style No: ${styleNo}`,
      `Price: ${price} (variant/offer/taxes ke hisaab se change ho sakta hai)`,
      "",
      "Aap chahein to main is product ka description/care/warranty bhi bata sakta/sakti hoon.",
    ].join("\n");
  }

  return [
    `Product: ${product?.name}`,
    `Code: ${code}`,
    `Category: ${category}`,
    `Item/Material: ${item}`,
    `Style No: ${styleNo}`,
    `Price: ${price} (may vary by variant/offer/taxes)`,
    "",
    "If you want, I can also share description/care/warranty details.",
  ].join("\n");
}

async function fetchProductContext(message) {
  const q = safeTrimMessage(message);
  if (!q) return [];

  try {
    const codes = extractPossibleCodes(q);
    const quoted = extractQuotedPhrases(q);
    const loose = buildLooseSearchString(q);

    // Prefer phrase match if user provided quoted product name.
    const phraseRx = quoted.length ? new RegExp(escapeRegex(quoted[0]), "i") : null;
    const looseRx = loose ? new RegExp(escapeRegex(loose), "i") : null;

    // Find product ids via code match first (high precision), then via product text match.
    const [variantHits, productHits] = await Promise.all([
      codes.length
        ? ProductVariants.find({ productCode: { $in: codes } }, { product: 1, productCode: 1 }).limit(10).lean()
        : ProductVariants.find(
            { productCode: { $regex: phraseRx || looseRx || /$^/ } },
            { product: 1, productCode: 1 }
          )
            .limit(10)
            .lean(),
      (async () => {
        const baseQuery = { isDeleted: { $ne: true } };

        // 1) Exact-ish phrase match on productName (highest value)
        if (phraseRx) {
          const hits = await Products.find(
            { ...baseQuery, $or: [{ productName: { $regex: phraseRx } }, { seo: { $regex: phraseRx } }] },
            { productName: 1, categories_id: 1, styleNo: 1, seo: 1 }
          )
            .limit(10)
            .lean();
          if (hits.length) return hits;
        }

        // 2) Mongo text index search (ProductsSchema has text index on productName + description)
        if (loose) {
          const hits = await Products.find(
            { ...baseQuery, $text: { $search: loose } },
            { productName: 1, categories_id: 1, styleNo: 1, seo: 1, score: { $meta: "textScore" } }
          )
            .sort({ score: { $meta: "textScore" } })
            .limit(10)
            .lean();
          if (hits.length) return hits;
        }

        // 3) Loose regex fallback (for small typos / partial)
        if (looseRx) {
          return Products.find(
            {
              ...baseQuery,
              $or: [
                { productName: { $regex: looseRx } },
                { seo: { $regex: looseRx } },
                { description: { $regex: looseRx } },
              ],
            },
            { productName: 1, categories_id: 1, styleNo: 1, seo: 1 }
          )
            .limit(10)
            .lean();
        }

        return [];
      })(),
    ]);

    const productIdsFromVariants = variantHits.map((v) => v.product).filter(Boolean);
    const productIdsFromProducts = productHits.map((p) => p._id).filter(Boolean);
    const productIds = Array.from(new Set([...productIdsFromVariants, ...productIdsFromProducts])).slice(0, 6);
    if (productIds.length === 0) return [];

    const products = await Products.find(
      { _id: { $in: productIds }, isDeleted: { $ne: true } },
      { productName: 1, categories_id: 1, styleNo: 1, seo: 1 }
    ).lean();

    const categoryIds = products.map((p) => p.categories_id).filter(Boolean);

    const [variants, categories, metalComps, stoneComps] = await Promise.all([
      ProductVariants.find(
        { product: { $in: productIds } },
        { product: 1, productCode: 1, price: 1, finalPrice: 1, grandTotal: 1, priceDetails: 1 }
      )
        .sort({ grandTotal: 1 })
        .limit(50)
        .lean(),
      categoryIds.length ? Categories.find({ _id: { $in: categoryIds } }, { title: 1 }).lean() : Promise.resolve([]),
      ProductMetalComponents.find({ product: { $in: productIds } }, { product: 1, metalType: 1 })
        .populate({ path: "metalType", select: "name" })
        .limit(200)
        .lean(),
      ProductStoneComponents.find({ product: { $in: productIds } }, { product: 1, stoneType: 1 })
        .populate({ path: "stoneType", select: "name" })
        .limit(200)
        .lean(),
    ]);

    const categoryMap = new Map(categories.map((c) => [String(c._id), c.title]));
  const variantsByProduct = new Map();
  for (const v of variants) {
    const key = String(v.product);
    const arr = variantsByProduct.get(key) || [];
    arr.push(v);
    variantsByProduct.set(key, arr);
  }

  const metalsByProduct = new Map();
  for (const m of metalComps) {
    const key = String(m.product);
    const name = m?.metalType?.name;
    if (!name) continue;
    const set = metalsByProduct.get(key) || new Set();
    set.add(name);
    metalsByProduct.set(key, set);
  }

  const stonesByProduct = new Map();
  for (const s of stoneComps) {
    const key = String(s.product);
    const name = s?.stoneType?.name;
    if (!name) continue;
    const set = stonesByProduct.get(key) || new Set();
    set.add(name);
    stonesByProduct.set(key, set);
  }

    return products.map((p) => {
    const pid = String(p._id);
    const v = (variantsByProduct.get(pid) || []).slice(0, 3);
    const categoryTitle = p.categories_id ? categoryMap.get(String(p.categories_id)) : undefined;
    const metals = metalsByProduct.get(pid) ? Array.from(metalsByProduct.get(pid)) : [];
    const stones = stonesByProduct.get(pid) ? Array.from(stonesByProduct.get(pid)) : [];

    // item/material hint (gold/silver/pearl etc) from metals/stones names
    const item = [...metals, ...stones].slice(0, 5);

    return {
      id: pid,
      name: p.productName,
      styleNo: p.styleNo || null,
      category: categoryTitle || null,
      item,
      variants: v.map((vv) => ({
        productCode: vv.productCode,
        // prefer computed selling price when available
        price: vv?.priceDetails?.grandTotal ?? vv?.grandTotal ?? vv?.finalPrice ?? vv?.price ?? null,
        currency: "INR",
      })),
    };
    });
  } catch (e) {
    console.log("fetchProductContext failed:", e?.message || e);
    return [];
  }
}

function fallbackOffTopicMessage(lang) {
  if (lang === "hi") {
    return (
      "Main sirf jewellery se related questions ka answer de sakta/sakti hoon. " +
      "Kripya gold/diamond/silver, ring/necklace, purity (18K/22K), sizing, care, warranty, " +
      "delivery/return, ya product-related sawaal poochhiye."
    );
  }
  return (
    "I can only answer jewellery-related questions. " +
    "Please ask about gold/diamond/silver, rings/necklaces, purity (18K/22K), sizing, care, warranty, " +
    "delivery/returns, or product-related questions."
  );
}

function buildSystemInstruction(lang) {
  const languageRule =
    lang === "hi"
      ? "Reply ONLY in Hindi (Devanagari)."
      : "Reply ONLY in English.";

  const deliveryMinDays = Number(getEnvString("ORDER_DELIVERY_MIN_DAYS", "3"));
  const deliveryMaxDays = Number(getEnvString("ORDER_DELIVERY_MAX_DAYS", "7"));
  const refundMinDays = Number(getEnvString("ORDER_REFUND_MIN_DAYS", "5"));
  const refundMaxDays = Number(getEnvString("ORDER_REFUND_MAX_DAYS", "10"));
  const returnPickupMinDays = Number(getEnvString("ORDER_RETURN_PICKUP_MIN_DAYS", "2"));
  const returnPickupMaxDays = Number(getEnvString("ORDER_RETURN_PICKUP_MAX_DAYS", "5"));
  const returnRefundMinDays = Number(getEnvString("ORDER_RETURN_REFUND_MIN_DAYS", String(refundMinDays)));
  const returnRefundMaxDays = Number(getEnvString("ORDER_RETURN_REFUND_MAX_DAYS", String(refundMaxDays)));
  const paymentFailRefundMinDays = Number(getEnvString("PAYMENT_FAILED_REFUND_MIN_DAYS", "3"));
  const paymentFailRefundMaxDays = Number(getEnvString("PAYMENT_FAILED_REFUND_MAX_DAYS", "7"));
  const paymentPendingAutoUpdateHours = Number(getEnvString("PAYMENT_PENDING_AUTO_UPDATE_HOURS", "24"));

  const policyLine =
    lang === "hi"
      ? `Store policy (use when asked): Delivery: ${deliveryMinDays}-${deliveryMaxDays} din (location/courier par depend). Return pickup: ${returnPickupMinDays}-${returnPickupMaxDays} din (address/serviceability par depend). Cancellation refund: ${refundMinDays}-${refundMaxDays} din (bank/UPI processing par depend). Return refund: ${returnRefundMinDays}-${returnRefundMaxDays} din (QC + bank processing par depend). Payment failed refund: ${paymentFailRefundMinDays}-${paymentFailRefundMaxDays} din (bank/UPI processing par depend). Payment pending: normally ${paymentPendingAutoUpdateHours} ghante ke andar update ho jata hai; Orders/Payments me status check karein, agar isse zyada pending rahe to transactionId/UPI reference ke saath support se contact karein.`
      : `Store policy (use when asked): Delivery: ${deliveryMinDays}-${deliveryMaxDays} days (depends on location/courier). Return pickup: ${returnPickupMinDays}-${returnPickupMaxDays} days (depends on address/serviceability). Cancellation refund: ${refundMinDays}-${refundMaxDays} days (depends on bank/UPI processing). Return refund: ${returnRefundMinDays}-${returnRefundMaxDays} days (depends on QC + bank processing). Payment failed refund: ${paymentFailRefundMinDays}-${paymentFailRefundMaxDays} days (depends on bank/UPI processing). Payment pending: usually updates within ${paymentPendingAutoUpdateHours} hours; check status in Orders/Payments, and if it stays pending beyond that, contact support with transactionId/UPI reference.`;

  const accountHelpLine =
    lang === "hi"
      ? "Account help (use when asked): Login ke liye /login page par jaayein. Agar password bhool gaye hain to 'Forgot Password' se reset karein. OTP/verification ho to wahi follow karein. Kisi bhi case me password/OTP kabhi share na karein. Main aapka account access nahi kar sakta/sakti—agar issue solve na ho to registered email/phone aur error screenshot ke saath support se contact karein."
      : "Account help (use when asked): For login, go to the /login page. If you forgot your password, use 'Forgot Password' to reset. If OTP/verification is required, follow the prompts. Never share your password/OTP. I can’t access your account—if it still fails, contact support with your registered email/phone and an error screenshot.";

  const couponHelpLine =
    lang === "hi"
      ? "Coupons help (use when asked): Coupon apply karne ke liye product ko Cart me add karein → Cart/Checkout page par 'Coupon/Promo code' box me code enter karein → Apply dabayein. Agar code apply nahi hota, to expiry, minimum order value, category/product restrictions, one-coupon-per-order rule, ya already-discounted items par validity check karein. Main coupon code invent nahi karunga/karungi—agar aap code batayein, main conditions samjha sakta/sakti hoon."
      : "Coupons help (use when asked): To apply a coupon, add the product to Cart → go to Cart/Checkout → enter the code in the 'Coupon/Promo code' box → click Apply. If it doesn’t work, check expiry, minimum order value, category/product restrictions, one-coupon-per-order rule, or whether it’s invalid on already-discounted items. I won’t invent coupon codes—if you share the code, I can help explain the likely conditions.";

  const offersHelpLine =
    lang === "hi"
      ? "Discounts & offers (use when asked): Current offers/discounts dekhne ke liye Shop page, product page, aur Cart/Checkout ka price breakdown check karein. Final payable price variant, making charges, GST/taxes, delivery charges, aur coupon eligibility par depend kar sakta hai. Main bina data ke koi offer % ya discount amount invent nahi karunga/karungi—agar aap product code ya screenshot/price breakup share karein to main explain kar dunga/ dungi ki discount kaise calculate hua."
      : "Discounts & offers (use when asked): To see current offers/discounts, check the Shop page, the product page, and the Cart/Checkout price breakdown. The final payable amount may depend on variant, making charges, GST/taxes, delivery charges, and coupon eligibility. I won’t invent an offer percentage/amount without data—share a product code or a screenshot/price breakdown and I can explain how the discount was applied.";
  return [
    "You are Aurora's jewellery assistant for an e-commerce store.",
    "You must answer ONLY jewellery-related questions: gold/diamond/silver, gemstones, purity (Karat), sizing, care, repairs, authenticity, pricing guidance (non-binding), order/delivery/returns, product selection.",
    `Language: ${languageRule}`,
    policyLine,
    accountHelpLine,
    couponHelpLine,
    offersHelpLine,
    "Important: If product details/prices are requested, ONLY use product data provided in PRODUCT_CATALOG_CONTEXT (if present). If product data is missing or ambiguous, ask a clarifying question (product name/code/category) instead of guessing.",
    "Response style: sound professional and helpful. Prefer 6-12 short lines. Use bullets for lists and keep numbers/prices easy to scan.",
    "If PRODUCT_CATALOG_CONTEXT has multiple matches, present up to 3 best matches as a list and ask the user to confirm the product code/name.",
    "If the user asks for price, include the currency and mention that final price may vary by variant/offer/taxes if applicable.",
    "If the user asks anything not related to jewellery or the store experience, politely refuse and reply with exactly this message (same language rule applies):",
    fallbackOffTopicMessage(lang),
    "When listing products, include: product name, product code (if available), category, item/material, and price.",
    "Do not claim you can access order status unless the user provides order number and even then ask to check in Orders page; do not invent data.",
  ].join("\n");
}

function formatProductCatalogContext(products) {
  if (!Array.isArray(products) || products.length === 0) return "";
  // Keep context compact and deterministic.
  const compact = products.slice(0, 5).map((p) => ({
    id: p.id,
    name: p.name,
    styleNo: p.styleNo,
    category: p.category,
    item: p.item,
    variants: p.variants,
  }));
  return `\n\nPRODUCT_CATALOG_CONTEXT (use this as the only source of truth for product data):\n${JSON.stringify(
    compact,
    null,
    2
  )}\n`;
}

async function generateGeminiReply({ apiKey, model, userText, lang, productContext }) {
  const primary = normalizeGeminiModelName(model) || "gemini-2.5-flash";
  const fallbacks = parseFallbackModels();
  const modelAttempts = Array.from(new Set([primary, ...fallbacks])).filter(Boolean).slice(0, 4);

  const systemText = `${buildSystemInstruction(lang)}${formatProductCatalogContext(productContext)}`;

  const payload = {
    systemInstruction: {
      role: "system",
      parts: [{ text: systemText }],
    },
    contents: [
      {
        role: "user",
        parts: [{ text: userText }],
      },
    ],
    generationConfig: {
      temperature: 0.45,
      maxOutputTokens: 768,
    },
  };

  let lastErr;
  for (const m of modelAttempts) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        m
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const res = await axios.post(url, payload, {
        timeout: 30000,
        headers: { "Content-Type": "application/json" },
      });

      const text =
        res?.data?.candidates?.[0]?.content?.parts?.map((p) => p?.text).filter(Boolean).join("") || "";
      return text.trim();
    } catch (e) {
      lastErr = e;
      const status = e?.response?.status;
      const code = e?.response?.data?.error?.code;
      // Retry with fallback models only on "temporarily unavailable" type errors.
      if (status === 503 || code === 503) continue;
      throw e;
    }
  }
  throw lastErr;
}

const exports = {};

exports.chat = async (req, res) => {
  try {
    const apiKey = getEnvString("GEMINI_API_KEY");
    const model = normalizeGeminiModelName(getEnvString("GEMINI_MODEL", "gemini-2.5-flash"));
    if (!apiKey) {
      return res.status(500).json({
        error: true,
        messagge: "AI is not configured on server (missing GEMINI_API_KEY).",
      });
    }

    const user = req.user;
    const userId = user?._id;
    if (!userId) {
      return res.status(401).json({ error: true, messagge: "Unauthorized" });
    }

    const message = safeTrimMessage(req.body?.message);
    if (!message) {
      return res.status(400).json({ error: true, messagge: "Message is required" });
    }
    if (message.length > 2000) {
      return res.status(400).json({ error: true, messagge: "Message too long" });
    }

    const lang = detectUserLanguage(message);

    // DB-first: handle "list products in price range" without Gemini (Gemini may be 503).
    const priceRange = parsePriceRange(message);
    const categoryHint = detectCategoryHint(message);
    const quoted = extractQuotedPhrases(message);
    const codes = extractPossibleCodes(message);
    const wantsList = isExplicitListRequest(message);
    const wantsOffersList = isOffersListRequest(message) && wantsList;
    const wantsCertificate = isCertificateRequest(message);

    // If user mentions a specific product name in quotes OR a product code, do NOT treat it as a list request.
    const wantsSpecificItem = quoted.length > 0 || codes.length > 0 || /\bproduct\s+name\b/i.test(message);

    if (!wantsSpecificItem && wantsList && priceRange) {
      const min = priceRange?.min ?? 0;
      const max = priceRange?.max ?? null;
      const category = categoryHint || "rings";
      const items = await fetchProductsByCategoryAndPrice({ categoryHint: category, min, max, limit: 10 });

      if (items.length) {
        const header =
          lang === "hi"
            ? `₹${min} से ₹${max ?? "∞"} रेंज में ${category} products (Top ${items.length}):`
            : `${category.charAt(0).toUpperCase() + category.slice(1)} products in ₹${min} to ₹${max ?? "∞"} range (Top ${items.length}):`;
        const lines = items
          .map(
            (p, idx) =>
              `${idx + 1}. ${p.name} (Code: ${p.productCode})\n   Category: ${p.category ?? "-"}\n   Price: ₹${p.price} ${p.currency}`
          )
          .join("\n\n");
        const footer =
          lang === "hi"
            ? "Aap kisi item ka detail chahte hain to product code bhej dijiye."
            : "If you want details for any item, share the product code.";
        const replyText = `${header}\n\n${lines}\n\n${footer}`;

        await AiChatMessage.create({ userId, role: "user", content: message, model });
        await AiChatMessage.create({ userId, role: "assistant", content: replyText, model });
        return res.status(200).json({ error: false, reply: replyText });
      }
    }

    // DB-first: list products with active discounts/offers.
    if (!wantsSpecificItem && wantsOffersList) {
      const offers = await fetchActiveOfferProducts({ limit: 20 });
      const replyText = formatOffersListAnswer({ lang, offers });
      await AiChatMessage.create({ userId, role: "user", content: message, model });
      await AiChatMessage.create({ userId, role: "assistant", content: replyText, model });
      return res.status(200).json({ error: false, reply: replyText });
    }

    // DB-first: product certificate URLs.
    if (wantsCertificate) {
      const cert = await fetchProductCertificateLinks({ codes, phrases: quoted });
      const replyText = formatCertificateAnswer({ lang, product: cert.product, links: cert.links, via: cert.via });
      await AiChatMessage.create({ userId, role: "user", content: message, model });
      await AiChatMessage.create({ userId, role: "assistant", content: replyText, model });
      return res.status(200).json({ error: false, reply: replyText });
    }

    const productContext = await fetchProductContext(message);

    // If the user asked about a specific product and we found matches, answer directly from DB.
    if (wantsSpecificItem && Array.isArray(productContext) && productContext.length) {
      const best = productContext[0];
      const replyText = formatSingleProductAnswer({ lang, product: best });
      await AiChatMessage.create({ userId, role: "user", content: message, model });
      await AiChatMessage.create({ userId, role: "assistant", content: replyText, model });
      return res.status(200).json({ error: false, reply: replyText });
    }

    await AiChatMessage.create({
      userId,
      role: "user",
      content: message,
      model,
    });

    let replyText = "";
    try {
      replyText = await generateGeminiReply({
        apiKey,
        model,
        userText: message,
        lang,
        productContext,
      });
    } catch (e) {
      const errMsg = e?.response?.data || e?.message || e;
      console.log("Gemini generateContent failed:", errMsg);
      // Gemini can be temporarily unavailable (503). If we already have product context, return it directly.
      if (Array.isArray(productContext) && productContext.length) {
        const top = productContext.slice(0, 3);
        const lines = top
          .map((p, idx) => {
            const v0 = p.variants?.[0];
            const price = v0?.price != null ? `₹${v0.price}` : "N/A";
            const code = v0?.productCode || "N/A";
            const item = (p.item || []).join(", ") || "-";
            return `${idx + 1}. ${p.name} (Code: ${code})\n   Category: ${p.category ?? "-"}\n   Item: ${item}\n   Price: ${price}`;
          })
          .join("\n\n");
        replyText =
          lang === "hi"
            ? `Abhi AI service busy hai, lekin catalog se ye matching products mile:\n\n${lines}\n\nKaunsa product chahiye? Code bhej dijiye.`
            : `AI service is busy right now, but I found these matching products in our catalog:\n\n${lines}\n\nWhich one do you want? Share the product code.`;
      } else {
        replyText =
          lang === "hi"
            ? "Abhi AI reply nahi de paa raha. Please thodi der baad try karein."
            : "AI couldn't reply right now. Please try again in a moment.";
      }
    }

    if (!replyText) replyText = fallbackOffTopicMessage(lang);

    await AiChatMessage.create({
      userId,
      role: "assistant",
      content: replyText,
      model,
    });

    return res.status(200).json({
      error: false,
      reply: replyText,
    });
  } catch (err) {
    console.log("AI chat error:", err?.message || err);
    return res.status(500).json({
      error: true,
      messagge: "AI chat failed",
    });
  }
};

exports.history = async (req, res) => {
  try {
    const user = req.user;
    const userId = user?._id;
    if (!userId) {
      return res.status(401).json({ error: true, messagge: "Unauthorized" });
    }

    const rawLimit = Number(req.query?.limit);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 200) : 50;

    const messages = await AiChatMessage.find({ userId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return res.status(200).json({
      error: false,
      messages: messages
        .slice()
        .reverse()
        .map((m) => ({
          id: String(m._id),
          role: m.role,
          content: m.content,
          createdAt: m.createdAt,
        })),
    });
  } catch (err) {
    console.log("AI chat history error:", err?.message || err);
    return res.status(500).json({
      error: true,
      messagge: "Unable to fetch chat history",
    });
  }
};

export default exports;

