import express from "express";
import passport from "passport";
import moment from "moment";
import mongoose from "mongoose";
import { parse as parseCsv } from "csv-parse/sync";

import Products from "../models/products.model.js";
import Categories from "../models/categories.model.js";
import ProductMetalComponents from "../models/productMetalComponents.model.js";
import ProductStoneComponents from "../models/productStoneComponents.model.js";
import ProductDiamondComponents from "../models/productDiamondComponents.model.js";
import ProductVariants from "../models/productVariants.model.js";
import ProductVariantMetalDetails from "../models/productVariantMetalDetails.model.js";
import ProductVariantStoneDetails from "../models/productVariantStoneDetails.model.js";
import ProductVariantDiamondDetails from "../models/productVariantDiamondDetails.model.js";
import ProductOtherSpecs from "../models/productOtherSpecs.model.js";
import ProductInventory from "../models/productInventory.model.js";
import Metals from "../models/metals.model.js";
import MetalPurity from "../models/metalpurity.model.js";
import MetalColors from "../models/metalcolors.model.js";
import TaxTypes from "../models/taxTypes.model.js";
import { computeTaxAmount } from "../utils/taxCalculation.js";
import {
  applyDefaultVariantPricesToRow,
  computeListingGrandTotal,
  ensureSingleDefaultMetalComponent,
  enrichProductsForPublicShopListing,
  loadMetalDetailsByVariantIds,
  pickDefaultComponentListingImages,
  productMatchesShopPriceRanges,
  resolveDefaultMetalComponentId,
  resolveProductListPrice,
} from "../utils/listingPrice.js";
import {
  cmsBestSellerRankAddFields,
  loadCmsBestSellerProductIds,
} from "../utils/shopPublicSort.js";
import { logActivity, logCrud, pickEntityName } from "../utils/activityLogger.js";
import DiamondVariants from "../models/diamondVariants.model.js";
import ProductReview from "../models/productReview.model.js";
import Settings from "../models/settings.model.js";
import Offers from "../models/productOffers.model.js";
import Stones from "../models/stones.model.js";
import OfferProduct from "../models/productOfferList.model.js";
import OrderProducts from "../models/orderProducts.model.js";
import Orders from "../models/orders.model.js";
import {
  resolveListAccess,
  resolveReadOneAccess,
  canAdd as roleCanAdd,
  canEdit as roleCanEdit,
  canDelete as roleCanDelete,
  forbidden403,
  withOwnScope,
} from "../utils/rolePermissions.js";
import OrderPayment from "../models/orderPayment.model.js";
import Customers from "../models/customer.model.js";
import cloudinaryUploadService from "../services/cloudinaryUploadService.js";

import productPrice from "../utils/productPrice.js";
import {
  getVariantIdsForProduct,
  netInventoryByBindingKey,
  computePublicInStockForProducts,
  computeTotalSellableQty,
  getAvailableQtyForBinding,
} from "../utils/metalComponentStock.js";

const LISTING_PRICE_AGG_EXPR = {
  $let: {
    vars: {
      grand: {
        $convert: {
          input: { $ifNull: ["$priceDetails.grandTotal", "$grandTotal", 0] },
          to: "double",
          onError: 0,
          onNull: 0,
        },
      },
      offer: {
        $convert: {
          input: { $ifNull: ["$priceDetails.offerPrice", 0] },
          to: "double",
          onError: 0,
          onNull: 0,
        },
      },
    },
    in: {
      $cond: [
        { $and: [{ $gt: ["$$offer", 0] }, { $lt: ["$$offer", "$$grand"] }] },
        "$$offer",
        "$$grand",
      ],
    },
  },
};

const LISTING_DISCOUNT_PCT_AGG_EXPR = {
  $convert: {
    input: { $ifNull: ["$priceDetails.totalDiscountPercent", 0] },
    to: "double",
    onError: 0,
    onNull: 0,
  },
};

/** Plain JSON objects so sellableQuantity is included in API responses (not stripped by Mongoose). */
async function attachSellableQuantitiesToList(products) {
  if (!Array.isArray(products) || !products.length) return products;

  const variantIds = products
    .map((p) => p?.variant_products?.[0]?._id)
    .filter(Boolean);
  const metalDetailsByVariantId = new Map();
  if (variantIds.length) {
    const rows = await ProductVariantMetalDetails.find({
      variant: { $in: variantIds },
    }).lean();
    for (const row of rows) {
      const vid = String(row.variant);
      if (!metalDetailsByVariantId.has(vid)) {
        metalDetailsByVariantId.set(vid, []);
      }
      metalDetailsByVariantId.get(vid).push(row);
    }
  }

  return Promise.all(
    products.map(async (p) => {
      const variants = p?.variant_products || [];
      const sellableQuantity = await computeTotalSellableQty(p._id, p, variants);
      const plain =
        p && typeof p.toObject === "function"
          ? p.toObject()
          : { ...p };
      const listingPrice = resolveProductListPrice(plain, metalDetailsByVariantId);
      const components = ensureSingleDefaultMetalComponent(
        plain.productMetalComponents || [],
      );
      const defaultCompId = resolveDefaultMetalComponentId(components);
      const { primary: defaultListingImage } = pickDefaultComponentListingImages(
        plain,
        defaultCompId,
        components,
      );
      return {
        ...plain,
        sellableQuantity,
        listingGrandTotal: listingPrice,
        ...(defaultListingImage ? { defaultListingImage } : {}),
      };
    }),
  );
}

const { getPriceDetails, getMetalRowPriceDetails } = productPrice;

const ALL_IMAGE_POPULATE = {
  path: "allImages",
  populate: [
    {
      path: "productVariant",
      select: "productCode variantCombination",
      populate: {
        path: "variantCombination",
        select: "name value",
        populate: { path: "variant", select: "name" },
      },
    },
    { path: "metalComponent", populate: ["metalType", "metalPurity", "metalColor"] },
    { path: "stoneComponent", populate: ["stoneType", "stoneColor"] },
    {
      path: "diamondComponent",
      populate: [{ path: "diamondVariants", populate: ["variantMaster", "variantValue"] }],
    },
  ],
};

function refLabelDoc(x) {
  if (!x || typeof x !== "object") return "";
  return x.name || x.title || x.value || "";
}

function formatMetalComponentDoc(m) {
  if (!m || typeof m !== "object") return "Metal";
  const mt = refLabelDoc(m.metalType);
  const mp = refLabelDoc(m.metalPurity);
  const mc = refLabelDoc(m.metalColor);
  const left = mt && mp ? `${mt} (${mp})` : mt || mp;
  const right = [left, mc].filter(Boolean).join(" · ");
  return right ? `Metal — ${right}` : "Metal";
}

function formatStoneComponentDoc(s) {
  if (!s || typeof s !== "object") return "Stone";
  const t = refLabelDoc(s.stoneType);
  const c = refLabelDoc(s.stoneColor);
  const mid = [t, c].filter(Boolean).join(" · ");
  return mid ? `Stone — ${mid}` : "Stone";
}

function formatDiamondComponentDoc(d) {
  if (!d || typeof d !== "object") return "Diamond";
  const dvs = d.diamondVariants;
  if (!Array.isArray(dvs) || !dvs.length) return "Diamond";
  const parts = dvs
    .map((row) => {
      if (!row || typeof row !== "object") return "";
      const master = refLabelDoc(row.variantMaster);
      const val = refLabelDoc(row.variantValue);
      if (master && val) return `${master}: ${val}`;
      return master || val;
    })
    .filter(Boolean);
  return parts.length ? `Diamond — ${parts.join("; ")}` : "Diamond";
}

function normIdRef(ref) {
  if (ref == null || ref === "") return null;
  if (typeof ref === "object" && ref._id != null) return String(ref._id);
  return String(ref);
}

function hasComponentBinding(img) {
  return !!(normIdRef(img.metalComponent) || normIdRef(img.stoneComponent) || normIdRef(img.diamondComponent));
}

/** Normalize image rows and attach per-SKU galleries (variant-specific + component-tagged + shared). */
function attachVariantImageGalleries(productDetails) {
  if (!productDetails || typeof productDetails !== "object") return;
  const rawImages = Array.isArray(productDetails.allImages) ? productDetails.allImages : [];
  const sortByOrder = (a, b) => (Number(a?.order) || 0) - (Number(b?.order) || 0);
  const normVariantId = (img) => {
    const pv = img?.productVariant;
    if (pv == null || pv === "") return null;
    if (typeof pv === "object" && pv._id != null) return String(pv._id);
    return String(pv);
  };
  for (const img of rawImages) {
    if (typeof img.metalComponent === "object" && img.metalComponent?._id) {
      img.bindingLabel = formatMetalComponentDoc(img.metalComponent);
    } else if (typeof img.stoneComponent === "object" && img.stoneComponent?._id) {
      img.bindingLabel = formatStoneComponentDoc(img.stoneComponent);
    } else if (typeof img.diamondComponent === "object" && img.diamondComponent?._id) {
      img.bindingLabel = formatDiamondComponentDoc(img.diamondComponent);
    }
    if (img?.productVariant && typeof img.productVariant === "object" && img.productVariant._id) {
      img.productVariant = img.productVariant._id;
    }
    if (img?.metalComponent && typeof img.metalComponent === "object" && img.metalComponent._id) {
      img.metalComponent = img.metalComponent._id;
    }
    if (img?.stoneComponent && typeof img.stoneComponent === "object" && img.stoneComponent._id) {
      img.stoneComponent = img.stoneComponent._id;
    }
    if (img?.diamondComponent && typeof img.diamondComponent === "object" && img.diamondComponent._id) {
      img.diamondComponent = img.diamondComponent._id;
    }
  }
  const variants = productDetails.variant_products;
  if (!Array.isArray(variants)) return;
  for (let i = 0; i < variants.length; i++) {
    const vid = variants[i]?._id != null ? String(variants[i]._id) : "";
    const specific = rawImages.filter((img) => normVariantId(img) && normVariantId(img) === vid);
    const shared = rawImages.filter((img) => !normVariantId(img) && !hasComponentBinding(img));
    const componentGlobal = rawImages.filter((img) => hasComponentBinding(img) && !normVariantId(img));
    variants[i].variantImages = [...specific.sort(sortByOrder), ...componentGlobal.sort(sortByOrder), ...shared.sort(sortByOrder)];
  }
}

function attachComponentMediaGroups(productDetails) {
  const rawImages = Array.isArray(productDetails.allImages) ? productDetails.allImages : [];
  const sortByOrder = (a, b) => (Number(a?.order) || 0) - (Number(b?.order) || 0);
  const groups = [];
  const seen = new Set();
  for (const img of rawImages) {
    if (!hasComponentBinding(img)) continue;
    let key;
    let label;
    if (img.metalComponent && typeof img.metalComponent === "object") {
      key = `metal:${img.metalComponent._id}`;
      label = formatMetalComponentDoc(img.metalComponent);
    } else if (img.stoneComponent && typeof img.stoneComponent === "object") {
      key = `stone:${img.stoneComponent._id}`;
      label = formatStoneComponentDoc(img.stoneComponent);
    } else if (img.diamondComponent && typeof img.diamondComponent === "object") {
      key = `diamond:${img.diamondComponent._id}`;
      label = formatDiamondComponentDoc(img.diamondComponent);
    } else continue;
    if (seen.has(key)) {
      const g = groups.find((x) => x.key === key);
      g.images.push(img);
    } else {
      seen.add(key);
      groups.push({ key, label, images: [img] });
    }
  }
  for (const g of groups) {
    g.images.sort(sortByOrder);
  }
  productDetails.componentMediaGroups = groups;
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const VARIANT_PRODUCT_POPULATE = [
  {
    path: "variantCombination",
    select: "name value variant",
    populate: { path: "variant", select: "name" },
  },
  {
    path: "metalDetails",
    populate: { path: "component", select: "_id" },
  },
  "stoneDetails",
  "diamondDetails",
];

function slugifyProductName(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

/** Resolve storefront URL key (seo slug, id, product name, or SKU code). */
async function findProductByPublicKey(param) {
  const key = decodeURIComponent(String(param || "")).trim();
  if (!key) return null;

  const baseQuery = { isDeleted: { $ne: true } };

  if (
    mongoose.Types.ObjectId.isValid(key) &&
    String(new mongoose.Types.ObjectId(key)) === key
  ) {
    const byId = await Products.findOne({ ...baseQuery, _id: key });
    if (byId) return byId;
  }

  let doc = await Products.findOne({ ...baseQuery, seo: key });
  if (doc) return doc;

  const esc = escapeRegex(key);
  doc = await Products.findOne({ ...baseQuery, seo: new RegExp(`^${esc}$`, "i") });
  if (doc) return doc;

  const nameFromSlug = key.replace(/-/g, " ").trim();
  if (nameFromSlug) {
    doc = await Products.findOne({
      ...baseQuery,
      productName: new RegExp(`^${escapeRegex(nameFromSlug)}$`, "i"),
    });
    if (doc) return doc;
  }

  const variant = await ProductVariants.findOne({ productCode: key }).select("product");
  if (variant?.product) {
    doc = await Products.findOne({ ...baseQuery, _id: variant.product });
    if (doc) return doc;
  }

  return null;
}

async function attachMetalFinishMeta(productDetails) {
  if (!productDetails || typeof productDetails !== "object") return;
  const metals = productDetails.productMetalComponents;
  if (!Array.isArray(metals) || !metals.length) return;

  const rawVariants = productDetails.variant_products;
  const variants = Array.isArray(rawVariants)
    ? rawVariants
    : rawVariants && typeof rawVariants === "object"
      ? Object.values(rawVariants)
      : [];
  const primary = variants[0];
  if (!primary?._id) return;

  const productId = productDetails._id;

  const meta = {};
  for (const m of metals) {
    const id = m?._id != null ? String(m._id) : "";
    if (!id) continue;
    const bindingKey = `metal:${id}`;
    const quantity =
      (await getAvailableQtyForBinding(productId, bindingKey)) ?? 0;
    try {
      const { priceDetails, offerDetails } = await getMetalRowPriceDetails(primary, id);
      meta[bindingKey] = {
        quantity,
        inStock: quantity > 0,
        priceDetails,
        offerDetails,
      };
    } catch (err) {
      console.error("attachMetalFinishMeta row failed:", id, err?.message || err);
      meta[bindingKey] = {
        quantity,
        inStock: quantity > 0,
      };
    }
  }
  if (Object.keys(meta).length) {
    productDetails.metalFinishMeta = meta;
  }
}

const router = express.Router();
const exports = {};
const { uploadMulterFile } = cloudinaryUploadService;

const title = "Products";
const roleTitle = "products";

/**
 * Clear admin message for Mongo duplicate key (E11000) on product save.
 * @param {unknown} err
 * @returns {string | null}
 */
function friendlyProductDuplicateError(err) {
  if (!err || err.code !== 11000) return null;
  const kv =
    err.keyValue && typeof err.keyValue === "object" && !Array.isArray(err.keyValue)
      ? err.keyValue
      : {};
  const keys = Object.keys(err.keyPattern || kv || {});
  if (kv.productName != null && String(kv.productName).trim() !== "") {
    return `Product name "${kv.productName}" already exists.`;
  }
  if (keys.includes("productName")) {
    return "This product name already exists.";
  }
  if (kv.seo != null && String(kv.seo).trim() !== "") {
    return `SEO slug "${kv.seo}" is already in use.`;
  }
  if (keys.includes("seo")) {
    return "This SEO slug is already in use.";
  }
  if (keys.length > 0) {
    const parts = Object.entries(kv).map(([k, v]) => `${k}: ${JSON.stringify(v)}`);
    return `Duplicate value (${parts.join(", ")}). This must be unique — update the field and try again.`;
  }
  return "This product conflicts with an existing record (a unique field is duplicated). Check product name and SEO.";
}

// get all items
exports.getAll = (req, res) => {
    const listAccess = resolveListAccess(req.user, roleTitle);
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const pageSizeRaw = parseInt(req.query.pageSize, 10);
    const pageSize = Math.min(Math.max(pageSizeRaw || 50, 1), 200);
    const skip = (page - 1) * pageSize;
    const searchRaw = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const search = searchRaw.length ? searchRaw : "";

    if (!listAccess.allowed) {
      return forbidden403(res);
    }

    let query = withOwnScope(
      { isDeleted: { $ne: true } },
      req.user._id,
      listAccess.scope
    );

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const rx = new RegExp(escaped, "i");

      // Collect matching product ids from related collections for code/category/item search
      Promise.all([
        ProductVariants.find({ productCode: { $regex: rx } }, { product: 1 }).limit(20000),
        Categories.find({ $or: [{ title: { $regex: rx } }, { seo: { $regex: rx } }] }, { _id: 1 }).limit(20000),
        Metals.find({ name: { $regex: rx } }, { _id: 1 }).limit(20000),
        Stones.find({ name: { $regex: rx } }, { _id: 1 }).limit(20000),
      ])
        .then(async ([variantHits, categoryHits, metalHits, stoneHits]) => {
          const productIdsFromVariants = variantHits.map((v) => v.product).filter(Boolean);
          const categoryIds = categoryHits.map((c) => c._id);
          const metalTypeIds = metalHits.map((m) => m._id);
          const stoneTypeIds = stoneHits.map((s) => s._id);

          const [metalCompHits, stoneCompHits] = await Promise.all([
            metalTypeIds.length
              ? ProductMetalComponents.find({ metalType: { $in: metalTypeIds } }, { product: 1 }).limit(20000)
              : Promise.resolve([]),
            stoneTypeIds.length
              ? ProductStoneComponents.find({ stoneType: { $in: stoneTypeIds } }, { product: 1 }).limit(20000)
              : Promise.resolve([]),
          ]);

          const productIdsFromMetals = metalCompHits.map((c) => c.product).filter(Boolean);
          const productIdsFromStones = stoneCompHits.map((c) => c.product).filter(Boolean);

          query = {
            ...query,
            $or: [
              { productName: { $regex: rx } },
              { seo: { $regex: rx } },
              { description: { $regex: rx } },
              ...(categoryIds.length ? [{ categories_id: { $in: categoryIds } }] : []),
              ...(productIdsFromVariants.length
                ? [{ _id: { $in: productIdsFromVariants } }]
                : []),
              ...(productIdsFromMetals.length ? [{ _id: { $in: productIdsFromMetals } }] : []),
              ...(productIdsFromStones.length ? [{ _id: { $in: productIdsFromStones } }] : []),
            ],
          };

          return Promise.all([
            Products.countDocuments(query),
            Products.find(query)
              .populate("variant_products")
              .populate("categories_id")
              .populate({
                path: "productMetalComponents",
                options: { sort: { createdAt: 1 } },
                populate: ["metalType"],
              })
              .populate({
                path: "productStoneComponents",
                populate: ["stoneType"],
              })
              .populate("productDiamondComponents")
              .populate("allImages")
              .sort({ createdAt: -1 })
              .skip(skip)
              .limit(pageSize),
          ]);
        })
        .then(async ([total, data]) => {
          const enriched = await attachSellableQuantitiesToList(data);
          res.json({
            data: enriched,
            total,
            page,
            pageSize,
            totalPages: Math.ceil(total / pageSize),
          });
        })
        .catch((err) => {
          res.json({
            messagge: "Error: " + err,
            variant: "error",
          });
        });
      return;
    }

    Promise.all([
      Products.countDocuments(query),
      Products.find(query)
        .populate("variant_products")
        .populate("categories_id")
        .populate({
          path: "productMetalComponents",
          options: { sort: { createdAt: 1 } },
          populate: ["metalType"],
        })
        .populate({
          path: "productStoneComponents",
          populate: ["stoneType"],
        })
        .populate("productDiamondComponents")
        .populate("allImages")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(pageSize),
    ])
      .then(async ([total, data]) => {
        const enriched = await attachSellableQuantitiesToList(data);
        res.json({
          data: enriched,
          total,
          page,
          pageSize,
          totalPages: Math.ceil(total / pageSize),
        });
      })
      .catch((err) => {
        res.json({
          messagge: "Error: " + err,
          variant: "error",
        });
      });
  }

// post new items
exports.add = async (req, res) => {
  const session = await mongoose.startSession();
  if (!roleCanAdd(req.user, roleTitle)) {
    return forbidden403(res);
  }
  try{
      session.startTransaction();  
      var {
        productMetalComponents,
        productDiamondComponents,
        productStoneComponents,
        variant_products,
        otherSpecs, 
        ...productDetails
      } = req.body;

      const isCreate = !productDetails?._id;
      if (isCreate) {
        const vps = Array.isArray(variant_products) ? variant_products : [];
        const hasSku = vps.some(
          (vp) =>
            vp &&
            typeof vp === "object" &&
            String(vp.productCode || "").trim().length > 0
        );
        if (!hasSku) {
          await session.abortTransaction();
          session.endSession();
          return res.json({
            messagge:
              "Please add at least one variant (Product Code) before saving the product.",
            variant: "error",
          });
        }
      }

      delete productDetails.meta_title;
      delete productDetails.meta_keywords;
      delete productDetails.meta_description;
      delete productDetails.description_short;
      if (!productDetails.seo && productDetails.productName) {
        productDetails.seo = String(productDetails.productName)
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "");
      }
      if(productDetails._id){
        var product = await Products.findByIdAndUpdate(productDetails._id, productDetails);
      }
      else{
        var product = await new Products(productDetails).save();
      }
      var dbProductMetalComponents =[];
      if(productMetalComponents){
        productMetalComponents = ensureSingleDefaultMetalComponent(productMetalComponents);
        var componentIds=[];
        for(const component of productMetalComponents){
          let componentId;
          var componentDetails = {
            ...component,
            product: product,
            created_user: req.body.created_user,
          }
          if(componentDetails._id){
            componentId = componentDetails._id;
            await ProductMetalComponents.findByIdAndUpdate(componentDetails._id, componentDetails);
          }
          else{
            var newComponent = await new ProductMetalComponents(componentDetails).save();
            componentId = newComponent._id;
          }
          dbProductMetalComponents.push(componentId);
          componentIds.push(componentId);
        }
        if(componentIds.length>0){
          await ProductMetalComponents.deleteMany({product:product, _id:{$nin:componentIds}});
        }
        else{
          await ProductMetalComponents.deleteMany({product:product});
        }
      }
      
      var dbProductDiamondComponents =[];
      if(productDiamondComponents){
        var componentIds=[];
        for(const component of productDiamondComponents){
          let componentId;
          var componentDetails = {
            ...component,
            product: product,
            created_user: req.body.created_user,
          }
          if(componentDetails._id){
            componentId = componentDetails._id;
            await ProductDiamondComponents.findByIdAndUpdate(componentDetails._id, componentDetails);
          }
          else{
            var newComponent = await new ProductDiamondComponents(componentDetails).save();
            componentId = newComponent._id;
          }
          dbProductDiamondComponents.push(componentId);
          componentIds.push(componentId);
        }
        if(componentIds.length>0){
          await ProductDiamondComponents.deleteMany({product:product, _id:{$nin:componentIds}});
        }
        else{
          await ProductDiamondComponents.deleteMany({product:product});
        }
      }
      
      var dbProductStoneComponents =[];
      if(productStoneComponents){
        var componentIds=[];
        for(const component of productStoneComponents){
          let componentId;
          var componentDetails = {
            ...component,
            product: product,
            created_user: req.body.created_user,
          }
          if(componentDetails._id){
            componentId = componentDetails._id;
            await ProductStoneComponents.findByIdAndUpdate(componentDetails._id, componentDetails);
          }
          else{
            var newComponent = await new ProductStoneComponents(componentDetails).save();
            componentId = newComponent._id;
          }
          dbProductStoneComponents.push(componentId);
          componentIds.push(componentId);
        }
        if(componentIds.length>0){
          await ProductStoneComponents.deleteMany({product:product, _id:{$nin:componentIds}});
        }
        else{
          await ProductStoneComponents.deleteMany({product:product});
        }
      }
      

      if(variant_products){
        var variantIds=[];
        for(const variant of variant_products){
          let variantId;
          var {
            metalDetails, 
            stoneDetails,
            diamondDetails,
            vendor,
            initialQuantity,
            ...variantDetail
          } = variant;
          var variantDetails = {
            ...variantDetail,
            product: product,
            created_user: req.body.created_user,
          }
          if(variantDetails._id){
            variantId = variantDetails._id;
            const { quantity: _omitQty, ...variantUpdate } = variantDetails;
            await ProductVariants.findByIdAndUpdate(variantDetails._id, variantUpdate);
          }
          else{
            variantDetails.quantity = initialQuantity ? initialQuantity : 0;
            var newComponent = await new ProductVariants(variantDetails).save();
            variantId = newComponent._id;
          }
          variantIds.push(variantId);

          if(metalDetails){
            var componentIds=[];
            var index=0;
            for(const component of metalDetails){
              let componentId;
              var componentDetails = {
                ...component,
                variant: variantId,
                component:dbProductMetalComponents[index],
                created_user: req.body.created_user,
              }
              if(componentDetails._id){
                componentId = componentDetails._id;
                await ProductVariantMetalDetails.findByIdAndUpdate(componentDetails._id, componentDetails);
              }
              else{
                var newComponent = await new ProductVariantMetalDetails(componentDetails).save();
                componentId = newComponent._id;
              }
              componentIds.push(componentId);
              index++;
            }
            if(componentIds.length>0){
              await ProductVariantMetalDetails.deleteMany({variant:variantId, _id:{$nin:componentIds}});
            }
          }
          if(stoneDetails){
            var componentIds=[];
            var index=0;
            for(const component of stoneDetails){
              let componentId;
              var componentDetails = {
                ...component,
                variant: variantId,
                component:dbProductStoneComponents[index],
                created_user: req.body.created_user,
              }
              if(componentDetails._id){
                componentId = componentDetails._id;
                await ProductVariantStoneDetails.findByIdAndUpdate(componentDetails._id, componentDetails);
              }
              else{
                var newComponent = await new ProductVariantStoneDetails(componentDetails).save();
                componentId = newComponent._id;
              }
              componentIds.push(componentId);
              index++;
            }
            if(componentIds.length>0){
              await ProductVariantStoneDetails.deleteMany({variant:variantId, _id:{$nin:componentIds}});
            }
          }
          if(diamondDetails){
            var componentIds=[];
            var index=0;
            for(const component of diamondDetails){
              let componentId;
              var componentDetails = {
                ...component,
                variant: variantId,
                component:dbProductDiamondComponents[index],
                created_user: req.body.created_user,
              }
              if(componentDetails._id){
                componentId = componentDetails._id;
                await ProductVariantDiamondDetails.findByIdAndUpdate(componentDetails._id, componentDetails);
              }
              else{
                var newComponent = await new ProductVariantDiamondDetails(componentDetails).save();
                componentId = newComponent._id;
              }
              componentIds.push(componentId);
              index++;
            }
            if(componentIds.length>0){
              await ProductVariantDiamondDetails.deleteMany({variant:variantId, _id:{$nin:componentIds}});
            }
          }
          if(vendor && initialQuantity){
            await new ProductInventory({
              product: product,
              variant: variantId,
              vendor: vendor,
              quantity: initialQuantity,
              date: new Date(),
              transactionType: 'cr'
            }).save();
          }
        }
        if(variantIds.length>0){
          await ProductVariants.deleteMany({product:product, _id:{$nin:variantIds}});
        }
        else{
          await ProductVariants.deleteMany({product:product});
        }
      }
      

      if(otherSpecs){
        var specIds=[];
        for(const specs of otherSpecs){
          let specId;
          var specDetails = {
            ...specs,
            product: product,
            created_user: req.body.created_user,
          }
          if(specDetails._id){
            specId = specDetails._id;
            await ProductOtherSpecs.findByIdAndUpdate(specDetails._id, specDetails);
          }
          else{
            var newSpecs = await new ProductOtherSpecs(specDetails).save();
            specId = newSpecs._id;
          }
          specIds.push(specId);
        }
        if(specIds.length>0){
          await ProductOtherSpecs.deleteMany({product:product, _id:{$nin:specIds}});
        }
        else{
          await ProductOtherSpecs.deleteMany({product:product});
        } 
      } 
      
      // if this was a new product, ensure at least one SKU exists.
      if (isCreate) {
        const skuCount = await ProductVariants.countDocuments({ product: product?._id });
        if (skuCount < 1) {
          await Products.findByIdAndDelete(product?._id);
          await session.abortTransaction().catch(() => {});
          session.endSession();
          return res.json({
            messagge:
              "Please add at least one variant (Product Code) before saving the product.",
            variant: "error",
          });
        }
      }

      const listingGrandTotal = computeListingGrandTotal(
        productMetalComponents,
        Array.isArray(variant_products) ? variant_products[0] : null,
      );
      await Products.findByIdAndUpdate(
        product._id,
        { listingGrandTotal },
        { session },
      );

      await session.commitTransaction();
      const isUpdate = Boolean(req.body?._id || productDetails?._id);
      const productLabel =
        req.body?.productName ||
        product?.productName ||
        req.body?.productCode ||
        product?.productCode ||
        String(product?._id || "");
      await logActivity({
        req,
        action: isUpdate ? "product_updated" : "product_created",
        entityType: "product",
        entityId: product?._id,
        description: isUpdate
          ? `Updated product - "${productLabel}"`
          : `Added new product - "${productLabel}"`,
        metadata: {
          productName: product?.productName,
          productCode: product?.productCode,
        },
      });
      res.json({
          messagge: title + " Added",
          variant: "success",
        })
    }
    catch(err){
      await session.abortTransaction();
      const messagge =
        friendlyProductDuplicateError(err) ||
        (typeof err?.message === "string" && err.message.trim()
          ? `Could not save product: ${err.message}`
          : "Could not save the product. Please check the form and try again.");
      res.json({
          messagge,
          variant: "error",
        })
    }
    session.endSession();
}
/* exports.add = async (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/add"]) {
      try{
        var productDetails = req.body;
        if(productDetails._id){
          var product = await Products.findByIdAndUpdate(productDetails._id, productDetails);
        }
        else{
          var product = await new Products(req.body).save();
        }
       
        var components = req.body.components;
        var componentIds=[];
        for(const component of components){
          let componentId;
          var componentDetails = {
            ...component,
            product: product,
            created_user: req.body.created_user,
          }
          if(componentDetails._id){
            componentId = componentDetails._id;
            await ProductComponents.findByIdAndUpdate(componentDetails._id, componentDetails);
          }
          else{
            var newComponent = await new ProductComponents(componentDetails).save();
            componentId = newComponent._id;
          }
          componentIds.push(componentId);
        }
        if(componentIds.length>0){
          await ProductComponents.deleteMany({product:product, _id:{$nin:componentIds}});
        }
        
        return res.json({
            messagge: title + " Added",
            variant: "success",
          })
      }
      catch(err){
        return res.json({
            messagge: " Error: " + err,
            variant: "error",
          })
      }
      
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  } */

exports.counts = (req, res) => {
    Products.countDocuments({isDeleted:{$ne:true}})
      .then((data) => res.json(data))
      .catch((err) =>
        res.status(400).json({
          messagge: "Error: " + err,
          variant: "error",
        })
      );
  }

//group name statistic
exports.statistic = (req, res) => {
    const listAccess = resolveListAccess(req.user, roleTitle);
    if (listAccess.allowed) {
      Products.aggregate([
        { $unwind: "$category_id" },
        {
          $group: {
            _id: "$category_id.label",
            count: { $sum: 1 },
          },
        },
      ]).then((data) => res.json(data));
    }
  }

// fetch data by id
exports.getById = (req, res) => {
    const readAccess = resolveReadOneAccess(req.user, roleTitle);
    if (!readAccess.allowed) {
      return forbidden403(res);
    }
    const findOne = () => {
      if (readAccess.scope === "own") {
        return Products.findOne({
          _id: req.params.id,
          "created_user.id": `${req.user._id}`,
        });
      }
      return Products.findById(req.params.id);
    };
    findOne()
      .populate({
        path: "productMetalComponents",
        options: { sort: { createdAt: 1 } },
        populate: ["metalType", "metalPurity", "metalColor"],
      })
      .populate({
        path: "productStoneComponents",
        populate: ["stoneType", "stoneColor", { path: "stoneVariants", populate: ["variantMaster", "variantValue"] }],
      })
      .populate({
        path: "productDiamondComponents",
        populate: [{ path: "diamondVariants", populate: ["variantMaster", "variantValue"] }],
      })
      .populate("otherSpecs")
      .populate({
        path: "variant_products",
        populate: VARIANT_PRODUCT_POPULATE,
      })
        .then((data) => {
          if (data) return res.json(data);
          return forbidden403(res);
        })
        .catch((err) =>
          res.status(400).json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
  }

// delete data by id
exports.deleteById = (req, res) => {
  const delAccess = roleCanDelete(req.user, roleTitle);

  if (!delAccess.allowed) {
    return forbidden403(res);
  }

  const filter =
    delAccess.scope === "own"
      ? {
          _id: req.params.id,
          "created_user.id": `${req.user._id}`,
        }
      : {
          _id: req.params.id,
        };

  Products.findById(req.params.id)
    .select("productName productCode")
    .then((productBefore) =>
      Products.updateOne(filter, {
        $set: { isDeleted: true },
      }).then(async (resdata) => {
        if (
          delAccess.scope !== "all" &&
          resdata.modifiedCount === 0
        ) {
          return forbidden403(res);
        }

        await logActivity({
          req,
          action: "product_deleted",
          entityType: "product",
          entityId: req.params.id,
          description: `Deleted product - "${
            productBefore?.productName ||
            productBefore?.productCode ||
            req.params.id
          }"`,
          metadata: {
            productName: productBefore?.productName,
            productCode: productBefore?.productCode,
          },
        });

        return res.json({
          messagge: `${title} Deleted`,
          variant: "info",
        });
      })
    )
    .catch((err) =>
      res.json({
        messagge: "Error: " + err,
        variant: "error",
      })
    );
};

// update data by id
exports.update = (req, res) => {
  const editAccess = roleCanEdit(req.user, roleTitle);

  if (!editAccess.allowed) {
    return forbidden403(res);
  }

  const filter =
    editAccess.scope === "own"
      ? {
          _id: req.params.id,
          "created_user.id": `${req.user._id}`,
        }
      : {
          _id: req.params.id,
        };

  Products.findOneAndUpdate(filter, req.body)
    .then(async (updated) => {
      if (!updated) {
        return res.status(403).json({
          message: {
            messagge: "You are not authorized, go away!",
            variant: "error",
          },
        });
      }

      const productLabel =
        updated?.productName ||
        req.body?.productName ||
        updated?.productCode ||
        req.params.id;

      await logActivity({
        req,
        action: "product_updated",
        entityType: "product",
        entityId: req.params.id,
        description: `Updated product - "${productLabel}"`,
      });

      return res.json({
        messagge: title + " Update",
        variant: "success",
      });
    })
    .catch((err) =>
      res.json({
        messagge:
          friendlyProductDuplicateError(err) ||
          (typeof err?.message === "string" &&
          err.message.trim()
            ? err.message
            : "Could not update the product."),
        variant: "error",
      })
    );
};

// get all items
exports.getAllPublic = (req, res) => {
  Products.find({ isActive: true,isDeleted:{$ne:true} })
    .then((data) => {
      res.json(data);
    })
    .catch((err) =>
      res.json({
        messagge: "Error: " + err,
        variant: "error",
      })
    );
}

exports.getSeoPublic = async (req, res) => {
  try{
    const param = req.params.seo;
    var result = await findProductByPublicKey(param);
    if (!result) {
      return res.status(404).json({
        messagge: "Product not found",
        variant: "error",
      });
    }
    result = await Products.findById(result._id)
                                      //.populate("variant_products")
                                      .populate("categories_id")
                                      .populate("promises")
                                      .populate("purchaseIncludes")
                                      .populate("occassions")
                                      .populate("tags")
                                      .populate("certifications")
                                      .populate({
                                        path: "productMetalComponents",
                                        populate: ["metalType","metalPurity","metalColor"]
                                      })
                                      .populate({
                                        path: "productStoneComponents",
                                        populate: ["stoneType","stoneColor",{
                                          path:"stoneVariants",
                                          populate:["variantMaster","variantValue"]
                                        }]
                                      })
                                      .populate({
                                        path: "productDiamondComponents",
                                        populate: [{
                                          path:"diamondVariants",
                                          populate:["variantMaster","variantValue"]
                                        }]
                                      })
                                      .populate({
                                        path: "variant_products",
                                        populate: VARIANT_PRODUCT_POPULATE,
                                      })
                                      .populate({
                                        path: "variants",
                                        populate: ["master","selectedValues"]
                                      })
                                      .populate(ALL_IMAGE_POPULATE)
                                      .populate("otherSpecs")
    var productDetails = JSON.parse(JSON.stringify(result));
    if (!productDetails?.seo && productDetails?.productName) {
      productDetails.seo = slugifyProductName(productDetails.productName);
    }
    attachComponentMediaGroups(productDetails);
    attachVariantImageGalleries(productDetails);
    try {
      await attachMetalFinishMeta(productDetails);
    } catch (metaErr) {
      console.error("attachMetalFinishMeta failed:", metaErr?.message || metaErr);
    }
    if(productDetails && productDetails.variant_products){
      var variants = result.variant_products;
      for(const [key, variant] of Object.entries(variants)){
      //for(const variant of variants){
        var {priceDetails, offerDetails} = await getPriceDetails(variant);
        productDetails.variant_products[key].priceDetails = priceDetails;
        productDetails.variant_products[key].offerDetails = offerDetails;
      }
    }
    return res.json(productDetails);
  }
  catch(error){
    return res.json({
      messagge: "Error: " + error,
      variant: "error",
    })
  }
}
exports.homePublic = (req, res) => {
  const mongoPost = [
    {
      $match: { isActive: true, isDeleted:{$ne:true} },
    },
    {
      $lookup: {
        from: "productimages",
        let: { pid: "$_id" },
        pipeline: [
          { $match: { $expr: { $eq: ["$product_id", "$$pid"] } } },
          { $sort: { order: 1 } },
        ],
        as: "allImages",
      },
    },
    { $sort: req.body.sort },
    { $limit: req.body.limit },
  ];

  Products.aggregate(mongoPost)
    .then((data) => {
      res.json(data);
    })
    .catch((err) =>
      res.json({
        messagge: "Error: " + err,
        variant: "error",
      })
    );
}


exports.getPublic = async (req, res) => {
  try{
    var mongoAggregate = [];
    var settingDetails = await Settings.findOne({},{gst:1});
    var gst = settingDetails.gst;
    var gstMultiplier = 1+(gst/100);
    var allMetals = await Metals.find({});
    var matchVariants = [];
    var matchQuery = {
      isActive: true, 
      isDeleted:{$ne:true}
    }
    if (req.body.text && String(req.body.text).trim() !== "") {
      const raw = String(req.body.text).trim();
      const safe = escapeRegex(raw);

      mongoAggregate.push({
        $lookup: {
          from: "productvariants",
          let: { productId: "$_id" },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ["$product", "$$productId"] },
                productCode: { $regex: safe, $options: "i" },
              },
            },
            { $limit: 1 },
          ],
          as: "codeMatchVariants",
        },
      });

      mongoAggregate.push({
        $addFields: { codeMatch: { $gt: [{ $size: "$codeMatchVariants" }, 0] } },
      });

      mongoAggregate.push({
        $lookup: {
          from: "categories",
          let: { categoryId: "$categories_id" },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ["$_id", "$$categoryId"] },
                $or: [
                  { title: { $regex: safe, $options: "i" } },
                  { seo: { $regex: safe, $options: "i" } },
                  { description: { $regex: safe, $options: "i" } },
                ],
              },
            },
            { $limit: 1 },
          ],
          as: "categoryMatch",
        },
      });

      mongoAggregate.push({
        $addFields: { categoryNameMatch: { $gt: [{ $size: "$categoryMatch" }, 0] } },
      });

      mongoAggregate.push({
        $match: {
          $or: [
            { codeMatch: true },
            { categoryNameMatch: true },
            { productName: { $regex: safe, $options: "i" } },
            { seo: { $regex: safe, $options: "i" } },
            { description: { $regex: safe, $options: "i" } },
          ],
        },
      });

      // Clean temporary fields (keeps response small; safe even if later stages project).
      mongoAggregate.push({ $unset: ["codeMatchVariants", "codeMatch", "categoryMatch", "categoryNameMatch"] });
    }
    //other offer filter
    var otherOfferFilters = req.body.godachiOffers && req.body.godachiOffers.length>0?
                        req.body.godachiOffers: null;
    if(otherOfferFilters){
      var offerProducts = await OfferProduct.find({offer:{$in:otherOfferFilters}})
                          .populate({
                            path:"variant",
                            select:{_id:1,product:1}
                          });

      if(offerProducts){
        matchQuery["_id"]={$in: [...new Set(offerProducts.map((productVariants)=>productVariants.variant.product))]};
      }
      matchVariants = offerProducts.map((productVariants)=>productVariants.variant._id)
    }


    mongoAggregate.push({
      $match:matchQuery
    })
    

    //features based filter -> trending filter, virtual try on filter
    const featuresFilters = [];
    if(req.body.trending && req.body.trending.length>0){
      featuresFilters.push(...req.body.trending);
    }
    if(req.body.virtualTry && req.body.virtualTry.length>0){
      featuresFilters.push("virtualTry");
    }
    if(featuresFilters.length>0){
      mongoAggregate.push({
        $match:{features:{$in:featuresFilters}}
      })
    }

    //rating filters
    const ratingsMongo = req.body.rating && req.body.rating.length>0
                            ?
                            {$match:{ratings:{$gte:Math.min(...req.body.rating)}}}
                            :null
    ratingsMongo?mongoAggregate.push(ratingsMongo):null;

    //occassion filter
    const occassionsMongo = req.body.occassions && req.body.occassions.length>0
                            ?
                            {$match:{occassions:{$in:req.body.occassions.map((option) => (mongoose.Types.ObjectId(option)))}}}
                            :null
    occassionsMongo?mongoAggregate.push(occassionsMongo):null;

    //shop for filter
    const shopForMongo = req.body.shopFor && req.body.shopFor.length>0
                            ?
                            {$match:{shopFor:{$in:req.body.shopFor}}}
                            :null
    shopForMongo?mongoAggregate.push(shopForMongo):null;

    if (Array.isArray(req.body.artificialReal) && req.body.artificialReal.length > 0) {
      const wanted = req.body.artificialReal
        .map((v) => (typeof v === "string" ? v.trim().toLowerCase() : ""))
        .filter((v) => v === "real" || v === "artificial");
      if (wanted.length > 0) {
        const orClauses = [{ artificialReal: { $in: wanted } }];
        if (wanted.includes("real")) {
          orClauses.push({ artificialReal: { $in: [null, ""] } });
          orClauses.push({ artificialReal: { $exists: false } });
        }
        mongoAggregate.push({ $match: { $or: orClauses } });
      }
    }

    if(req.body.categories && req.body.categories.length>0){
      var categoryIds = req.body.categories.map((option) => (mongoose.Types.ObjectId(option)))
      mongoAggregate.push({
        $match:{ categories_id: { $in: categoryIds } }
      })
    }
    //material filter
    var allStones = await Stones.find({materialFilter: true},{_id:1});
    var allStoneIds = allStones.map((stoneFilter)=>stoneFilter._id.toString());
    var materialMetalFilters = req.body.material && req.body.material.length>0 ? req.body.material: [];
    materialMetalFilters = materialMetalFilters.filter(item => !["diamond","stones"].includes(item) && !allStoneIds.includes(item));
    var isMaterialMetalSelected = materialMetalFilters.length>0?true:false;
    if(isMaterialMetalSelected){
      mongoAggregate.push({
        $lookup: {
          from: "productmetalcomponents",
          localField: "_id",
          foreignField: "product",
          as: "metalComponents",
        },
      })
  
      // metal material filter
      isMaterialMetalSelected?mongoAggregate.push({
        $match:{"metalComponents.metalType":{$in:materialMetalFilters.map((option) => (mongoose.Types.ObjectId(option)))}}
      }):null;
  
      //metal color filter
      const metalColorsMongo = req.body.metalColor && req.body.metalColor.length>0
                              ?
                              {$match:{"metalComponents.metalColor":{$in:req.body.metalColor.map((option) => (mongoose.Types.ObjectId(option)))}}}
                              :null
      metalColorsMongo?mongoAggregate.push(metalColorsMongo):null;
  
      //metal purity filters
      allMetals.forEach((metal)=>{
        var purityShortName = `${metal.name.toLowerCase()}Purity`;
        const metalPurityMongo = req.body[purityShortName] && req.body[purityShortName].length>0
                                ?
                                {$match:{"metalComponents.metalPurity":{$in:req.body[purityShortName].map((option) => (mongoose.Types.ObjectId(option)))}}}
                                :null
        metalPurityMongo?mongoAggregate.push(metalPurityMongo):null;
      })
    }
    
    //material diamond filter
    var isMaterialDiamondSelected = req.body.material && req.body.material.length>0 ?
                                  (req.body.material.includes("diamond")?true:false)
                                  : false;
    if(isMaterialDiamondSelected){
      mongoAggregate.push({
        $lookup: {
          from: "productdiamondcomponents",
          localField: "_id",
          foreignField: "product",
          as: "diamondComponents",
        },
      },{
        $addFields: {diamondComponentsCount: {$size: "$diamondComponents"}}
      })
      isMaterialDiamondSelected?mongoAggregate.push({
        $match: {diamondComponentsCount: {$gte: 1}}
      }):null;
      var allDiamondVariants = await DiamondVariants.find({}).populate("variants")
        allDiamondVariants.forEach((diamondVariant)=>{
          var diamondVariantShortName = `diamond${diamondVariant.name.toLowerCase()}`;
          const diamondVariantMongo = req.body[diamondVariantShortName] && req.body[diamondVariantShortName].length>0
                                      ?
                                      {$match:{"diamondComponents.diamondVariants.variantValue":{$in:req.body[diamondVariantShortName].map((option) => (mongoose.Types.ObjectId(option)))}}}
                                      :null
          diamondVariantMongo?mongoAggregate.push(diamondVariantMongo):null;
        })
    }
    //material stone filter
    
    var selectedStoneFilters = [];
    if(req.body.material && req.body.material.length>0 ){
      //selectedStoneFilters = [...new Set([...allStoneIds, ...req.body.material])]
      selectedStoneFilters = req.body.material.filter(x => allStoneIds.includes(x))
    }
    var isMaterialStoneSelected = req.body.material && req.body.material.length>0 ?
                                  (
                                    req.body.material.includes("stones")
                                    ?true:false
                                  )
                                  : false;
    if(req.body.stones && req.body.stones.length>0){
      selectedStoneFilters =  [...new Set([...selectedStoneFilters, ...req.body.stones])]
    }
    var isStoneFilterSelected = selectedStoneFilters.length>0?true:false;
    if(isMaterialStoneSelected||isStoneFilterSelected){
      mongoAggregate.push({
        $lookup: {
          from: "productstonecomponents",
          localField: "_id",
          foreignField: "product",
          as: "stoneComponents",
        },
      },{
        $addFields: {stoneComponentsCount: {$size: "$stoneComponents"}}
      })
    }

    isMaterialStoneSelected?mongoAggregate.push({
      $match: {stoneComponentsCount: {$gte: 1}}
    }):null;

    if(isStoneFilterSelected){
      //stone filter
      
      const stonesMongo = selectedStoneFilters.length>0
                              ?
                              {$match:{"stoneComponents.stoneType":{$in:selectedStoneFilters.map((option) => (mongoose.Types.ObjectId(option.toString())))}}}
                              :null
      stonesMongo?mongoAggregate.push(stonesMongo):null;
      //stone color filter
      const stoneColorsMongo = req.body.stoneColor && req.body.stoneColor.length>0
                              ?
                              {$match:{"stoneComponents.stoneColor":{$in:req.body.stoneColor.map((option) => (mongoose.Types.ObjectId(option)))}}}
                              :null
      stoneColorsMongo?mongoAggregate.push(stoneColorsMongo):null;
    }
    


    /* mongoAggregate.push({
      $lookup: {
        from: "productvariants",
        localField: "_id",
        foreignField: "product",
        as: "variantProduct",
      },
    }) */

    //price filter
    var priceFilters = req.body.price && req.body.price.length>0?
                        req.body.price: null;
    var priceMongoArray = [];
    if(priceFilters){
      priceFilters.forEach((priceFilter)=>{
        var priceArray = priceFilter.split("-");
        var minPrice = parseInt(priceArray[0]);
        var maxPrice = parseInt(priceArray[1]);
        var filterQuery = {
          $gte:minPrice,
        }
        if(maxPrice>0){
          filterQuery["$lte"]=maxPrice;
        }
        priceMongoArray.push({
          "priceDetails.grandTotal":filterQuery
        })
      })
      //priceMongoFilter.push({$match:{$or:priceMongoArray}});
    }

    const publicSortKey = req.body.sort
      ? String(req.body.sort).toLowerCase()
      : "";
    const isPriceSort = publicSortKey === "pricelow" || publicSortKey === "pricehigh";
    const hasPriceRangeFilter = Array.isArray(priceFilters) && priceFilters.length > 0;
    const useListingPricePipeline = isPriceSort || hasPriceRangeFilter;
    const priceSortSkip = Number(req.body.skip) || 0;
    const priceSortLimit =
      req.body.limit && req.body.limit != 0 ? Number(req.body.limit) : 16;

    var variantMatch = { 
      $expr: { $eq: ['$product', '$$variantId'] } 
    }
    if(matchVariants.length>0){
      variantMatch["_id"]={$in:matchVariants}
    }
    var variantAndCond = [];
    if (priceMongoArray.length > 0 && !useListingPricePipeline) {
      variantAndCond.push({ $or: priceMongoArray });
    }
    var variantAndMatch = {};
    if(variantAndCond.length>0){
      variantAndMatch["$and"]=variantAndCond;
    }

    let cmsBestSellerObjectIds = [];
    let cmsBestSellerNotRanked = 99999;
    if (publicSortKey === "best") {
      const cms = await loadCmsBestSellerProductIds();
      cmsBestSellerObjectIds = cms.objectIds;
      cmsBestSellerNotRanked = cms.notRanked;
    }

    if (publicSortKey === "best") {
      mongoAggregate.push({
        $lookup: {
          from: "orderproducts",
          let: { productId: "$_id" },
          pipeline: [
            { $match: { $expr: { $eq: ["$product", "$$productId"] } } },
            {
              $lookup: {
                from: "orders",
                localField: "order",
                foreignField: "_id",
                as: "ordRow",
              },
            },
            { $unwind: "$ordRow" },
            { $match: { "ordRow.isCancelled": { $ne: true } } },
            { $group: { _id: null, totalQty: { $sum: "$qty" } } },
          ],
          as: "salesStats",
        },
      });
      mongoAggregate.push({
        $addFields: {
          unitsSold: {
            $ifNull: [{ $arrayElemAt: ["$salesStats.totalQty", 0] }, 0],
          },
        },
      });
    }

    mongoAggregate.push(
      {$project: {
          productName: 1,
          categories_id: 1,
          seo:1,
          ratings:1,
          reviews:1,
          artificialReal:1,
          createdAt: 1,
          updatedAt: 1,
          ...(publicSortKey === "best" ? { unitsSold: 1 } : {}),
      }},
    )
    const variantPickSort = useListingPricePipeline
      ? { instock: -1, createdAt: 1 }
      : { instock: -1, listingPrice: 1 };

    mongoAggregate.push({
      '$lookup': {
        'from': 'productvariants',
        'let': {
          'variantId': '$_id'
        },
        'pipeline': [{
            '$match': variantMatch
          },
          {
            '$match': variantAndMatch
          },
          {
            $addFields: {
              instock: { $cond: [{ $gt: ["$quantity", 0] }, 1, 0] },
              listingPrice: LISTING_PRICE_AGG_EXPR,
              listingDiscountPct: LISTING_DISCOUNT_PCT_AGG_EXPR,
            },
          },
          {
            '$sort': variantPickSort,
          }, {
            '$limit': 1
          },
        ],
        'as': 'variantProduct'
      }
    },{
      $unwind:{
        path:"$variantProduct"
      }
    })

    if (publicSortKey === "best") {
      mongoAggregate.push(
        cmsBestSellerRankAddFields(
          cmsBestSellerObjectIds,
          cmsBestSellerNotRanked,
        ),
      );
    }

    let sortMongo = { $sort: { "variantProduct.instock": -1,updatedAt: -1 } };
    if(req.body.sort){
      switch(publicSortKey){
        case "pricehigh":
        case "pricelow":
          break;
        case "new":
          sortMongo = { $sort: { createdAt: -1 } };
          break;
        case "best":
          sortMongo = {
            $sort: {
              "variantProduct.instock": -1,
              cmsBestSellerRank: 1,
              unitsSold: -1,
              ratings: -1,
            },
          };
          break;
        case "discount":
          sortMongo = {
            $sort: {
              "variantProduct.instock": -1,
              "variantProduct.listingDiscountPct": -1,
            },
          };
          break;
        case "rating":
          sortMongo = { $sort: { "variantProduct.instock": -1, ratings: -1 } };
          break;
      }
    }
    
    mongoAggregate.push(sortMongo);
    //mongoAggregate.push({ $sort: { "variantProduct.instock": -1 } });

    const skipMongo = req.body.skip && req.body.skip != 0
      ? { $skip: req.body.skip }
      : { $skip: 0 };
    const limitMongo = req.body.limit && req.body.limit != 0
      ? { $limit: req.body.limit }
      : { $limit: 16 };

    var facetMongo = [];
    if (!useListingPricePipeline) {
      facetMongo.push(skipMongo);
      facetMongo.push(limitMongo);
    }

    facetMongo.push({
      $lookup: {
        from: "categories",
        localField: "categories_id",
        foreignField: "_id",
        as: "categories_id",
      },
    })
    facetMongo.push({
      $unwind: {
        path: "$categories_id",
        preserveNullAndEmptyArrays: true,
      },
    })

    facetMongo.push({
      $lookup: {
        from: "productimages",
        let: { pid: "$_id" },
        pipeline: [
          { $match: { $expr: { $eq: ["$product_id", "$$pid"] } } },
          { $sort: { order: 1 } },
        ],
        as: "allImages",
      },
    })

    mongoAggregate.push({ $facet: {
        count:  [{ $count: "count" }],
        data: facetMongo
    }})
    var productList = await Products.aggregate(mongoAggregate)
    const payload = productList?.[0];
    if (payload?.data?.length) {
      const stockMap = await computePublicInStockForProducts(
        payload.data.map((p) => p._id),
      );
      payload.data = payload.data.map((p) => ({
        ...p,
        inStock: Boolean(stockMap[String(p._id)]),
      }));
      payload.data = await enrichProductsForPublicShopListing(payload.data, {
        ProductMetalComponents,
        ProductVariantMetalDetails,
      });
      if (useListingPricePipeline) {
        if (hasPriceRangeFilter) {
          payload.data = payload.data.filter((p) =>
            productMatchesShopPriceRanges(p.listingGrandTotal, priceFilters),
          );
        }
        if (isPriceSort) {
          payload.data.sort((a, b) => {
            const stockA =
              a.inStock || Number(a.variantProduct?.quantity ?? 0) > 0 ? 1 : 0;
            const stockB =
              b.inStock || Number(b.variantProduct?.quantity ?? 0) > 0 ? 1 : 0;
            if (stockB !== stockA) return stockB - stockA;
            const pa = Number(a.listingGrandTotal) || 0;
            const pb = Number(b.listingGrandTotal) || 0;
            if (pa !== pb) {
              return publicSortKey === "pricelow" ? pa - pb : pb - pa;
            }
            return String(a.productName || "").localeCompare(String(b.productName || ""));
          });
        }
        payload.count = [{ count: payload.data.length }];
        payload.data = payload.data.slice(priceSortSkip, priceSortSkip + priceSortLimit);
      }
    }

    return res.json(payload);
  }
  catch(err){
    console.error(err)
    return res.json({
      messagge: "Error: " + err,
      variant: "error",
    })
  }
  
}

exports.checkProductCodeAvailable = async (req, res) => {
  var productCode = req.body.productCode;
  var productId = req.body.productId;
  var query = {
    productCode: productCode
  }
  if(productId)
    query.product= {$ne:productId}
  var doesExists = await ProductVariants.findOne(query);
  if(doesExists)
    return res.json({success: false});
  return res.json({success: true});
}

exports.checkProductSeoAvailable = async (req, res) => {
  var seoUrl = req.body.seoUrl;
  var productId = req.body.productId;
  var query = {
    seo: seoUrl
  }
  if(productId)
    query._id= {$ne:productId}
  var doesExists = await Products.findOne(query);
  if(doesExists)
    return res.json({success: false});
  return res.json({success: true});
}

exports.offerSearchProducts = async (req, res) => {
  try{
    const {
      offerId,
      //selected,
      selectedDate
    } = req.body
    if(!selectedDate)
      return res.json([]);
    var offerIdMatch = {};
    if(offerId){
      offerIdMatch["$ne"]=["$offer",mongoose.Types.ObjectId(offerId)];
    }
    var startDate = new Date(selectedDate[0]);
    var endDate = new Date(selectedDate[1]);
    /* var productList = await ProductVariants.find({_id:{$nin: selected}})
                      .populate({ 
                                  path:"product",
                                  populate:[
                                    "categories_id",
                                    {
                                      path: "productMetalComponents",
                                      populate: ["metalType"]
                                    },
                                    {
                                      path: "productStoneComponents",
                                      populate: ["stoneType"]
                                    },
                                    "productDiamondComponents"
                                  ]}); */
    var productList = await ProductVariants.aggregate([
      //{$match:{_id:{$nin: selected.map((sel)=>mongoose.Types.ObjectId(sel))}}},
      {$lookup: {
         from: "products",
         localField: "product",
         foreignField: "_id",
         as: "product"
      }},
      {$unwind: {path:"$product"}},
      {$lookup: {
         from: "categories",
         localField: "product.categories_id",
         foreignField: "_id",
         as: "product.categories_id"
      }},
      {$unwind: {path:"$product.categories_id"}},
      {$lookup: {
         from: "productmetalcomponents",
         localField: "product._id",
         foreignField: "product",
         as: "productMetalComponents"
      }},
      {$lookup: {
         from: "metals",
         localField: "productMetalComponents.metalType",
         foreignField: "_id",
         as: "metalType"
      }},
      {$lookup: {
         from: "productstonecomponents",
         localField: "product._id",
         foreignField: "product",
         as: "productStoneComponents"
      }},
      {$lookup: {
         from: "stones",
         localField: "productStoneComponents.stoneType",
         foreignField: "_id",
         as: "stoneType"
      }},
      {$lookup: {
         from: "productdiamondcomponents",
         localField: "product._id",
         foreignField: "product",
         as: "productDiamondComponents"
      }},
      {
        '$lookup': {
          'from': 'productofferlists',
          'let': {
            'variantId': '$_id'
          },
          'pipeline': [{
              '$match': { 
                  $expr:{$and:[
                    { $eq: ['$variant', '$$variantId'] },
                    offerIdMatch
                  ]} 
                 

              }
            },
            {$lookup: {
                 from: "productoffers",
                 localField: "offer",
                 foreignField: "_id",
                 as: "offer"
              }},
              {$unwind: {path:"$offer"}},
              {$match: {
                  $or:[
                      {"offer.offerPeriod.0":{$gte:startDate,$lte:endDate}},
                      {"offer.offerPeriod.1":{$gte:startDate,$lte:endDate},}
                  ]
              }},
              {$limit:1}
          ],
          'as': 'offers'
        }
      },
      {$unwind: {path:"$offers", preserveNullAndEmptyArrays: true}},
  ]);

    const metalDetailsByVariantId = await loadMetalDetailsByVariantIds(
      productList.map((row) => row._id),
      ProductVariantMetalDetails,
    );
    for (const row of productList) {
      const comps = Array.isArray(row.productMetalComponents)
        ? [...row.productMetalComponents].sort(
            (a, b) =>
              new Date(a.createdAt || 0) - new Date(b.createdAt || 0),
          )
        : [];
      applyDefaultVariantPricesToRow(row, metalDetailsByVariantId, comps);
    }

    res.json(productList);
  }
  catch(err){
    res.json({
      messagge: "Error: " + err,
      variant: "error",
    })
  }
}

exports.changeProductApproval = async (req, res) => {
  try{
    const {
      id,
      state
    } = req.params
    const product = await Products.findById(id).select("productName productCode");
    var productList = await Products.updateOne({_id:id},{$set:{isApproved: state}});
    await logActivity({
      req,
      action: "product_approval_changed",
      entityType: "product",
      entityId: id,
      description: `${state === "true" || state === true ? "Approved" : "Unapproved"} product "${pickEntityName(product) || id}"`,
    });
    res.json({ ...productList, variant: "success" });
  }
  catch(err){
    res.json({
      messagge: "Error: " + err,
      variant: "error",
    })
  }
}
exports.changeProductActive = async (req, res) => {
  try{
    const {
      id,
      state
    } = req.params
    const product = await Products.findById(id).select("productName productCode");
    var productList = await Products.updateOne({_id:id},{$set:{isActive: state}});
    await logActivity({
      req,
      action: "product_status_changed",
      entityType: "product",
      entityId: id,
      description: `${state === "true" || state === true ? "Activated" : "Deactivated"} product "${pickEntityName(product) || id}"`,
    });
    res.json({ ...productList, variant: "success" });
  }
  catch(err){
    res.json({
      messagge: "Error: " + err,
      variant: "error",
    })
  }
}

exports.getAllReviews = async (req, res) => {
  try{
    const {
      productId
    } = req.params
    const limit = Math.max(1, Math.min(100, Number(req.query?.limit ?? 5) || 5));
    var user = req.user;
    var reviewList = await ProductReview.find({product: productId, isActive: true})
      .populate("customer", "name email phone")
      .sort({ createdAt: -1 })
      .limit(limit);
    var productDetails = await Products.findOne({_id: productId},{ratings:1,reviews:1})
    if(!productDetails){
      return res.json({
        canReview: false,
        totalReviews: 0,
        totalRatings: 0,
        list: []
      });
    }
    var totalReviews = productDetails.reviews?productDetails.reviews:0;
    var totalRatings = productDetails.ratings?productDetails.ratings:0;
    let canUserPostReview = false;
    if(user)
      canUserPostReview = await ProductReview.canUserPostReview(productId,user._id)

    res.json({
      canReview: canUserPostReview,
      totalReviews,
      totalRatings,
      list: reviewList
    });
  }
  catch(err){
    res.json({
      messagge: "Error: " + err,
      variant: "error",
    })
  }
}
exports.postReview = async (req, res) => {
  try{
    var {
      productId
    } = req.params;
    const {
      rating,
      images,
      videos,
      review
    } = req.body;
    var user = req.user;

    const ratingNumber = Math.max(1, Math.min(5, Number(rating) || 0));
    if(!ratingNumber){
      return res.json({
        messagge: "Please select a rating",
        variant: "error",
      })
    }

    const productDetails = await Products.findOne({_id: productId}, {_id: 1});
    if(!productDetails){
      return res.json({
        messagge: "Product not found",
        variant: "error",
      })
    }

    var hasReviewed = await ProductReview.findOne({
      product: productId,
      customer: user._id
    });
    if(hasReviewed){
      return res.json({
        messagge: "You have already reviewed this product",
        variant: "error",
      })
    }

    const reviewFiles = Array.isArray(req.files) ? req.files : [];
    const uploadedMedia = reviewFiles.length
      ? await Promise.all(
          reviewFiles.map(async (file) => {
            const uploaded = await uploadMulterFile(file, {
              folder: `${process.env.FOLDER_NAME || "uploads"}/reviews`,
              mimeType: file.mimetype,
              tags: ["product-review", String(productId)],
            });
            return {
              url: uploaded.url,
              publicId: uploaded.publicId,
              type: uploaded.resourceType === "video" ? "video" : "image",
              name: file.originalname || uploaded.originalFilename || "",
            };
          }),
        )
      : [];
    const imageRows = uploadedMedia.filter((item) => item.type === "image");
    const videoRows = uploadedMedia.filter((item) => item.type === "video");
    const fallbackImages = Array.isArray(images) ? images : images ? [images] : [];
    const fallbackVideos = Array.isArray(videos) ? videos : videos ? [videos] : [];
    
    // add review to product review model
    var productReview = await new ProductReview({
      product: productId,
      customer: user._id,
      rating: ratingNumber,
      images: imageRows.length ? imageRows : fallbackImages,
      videos: videoRows.length ? videoRows : fallbackVideos,
      review: typeof review === "string" ? review.trim() : ""
    }).save();
    //update product total review
    if(!productReview){
      return res.json({
        messagge: "Some error occured. Please try again after some time",
        variant: "error",
      })
    }
    var getAverageUserReviews = await ProductReview.getAverageUserReviews(productId);
    if(getAverageUserReviews){
        await Products.updateOne({_id:productId},{$set:{
          reviews: getAverageUserReviews.totalReviews,
          ratings: getAverageUserReviews.rating
        }});
    }
    return res.json({
      messagge: "Product Review Added Successfully",
      variant: "success",
    })
  }
  catch(err){
    return res.json({
      messagge: "Error: " + err,
      variant: "error",
    })
  }
}

exports.getSearchResult = async (req, res) => {
  try{
    var query = req.body.query;
    var categoriesList = await Categories.find({"title": { $regex: query, $options: 'i'}}).limit(3);
    var productlist = await Products.aggregate([
      {
        $match:{$text:{$search:query}, isActive: true, 
        isDeleted:{$ne:true}}
      },
      {
        $limit:5
      },
      {
        '$lookup': {
          'from': 'productvariants',
          'let': {
            'variantId': '$_id'
          },
          'pipeline': [{
              '$match': { 
                $expr: { $eq: ['$product', '$$variantId'] } 
              }
            },
            {$addFields: {"instock":{$cond: [ {$gt:["$quantity",0]}, 1 , 0 ]}}},
            {
              '$sort': {  "instock":-1,'grandTotal': 1 }
            }, {
              '$limit': 1
            },
          ],
          'as': 'variantProduct'
        }
      },{
        $unwind:{
          path:"$variantProduct"
        }
      },
      {
        $lookup: {
          from: "productimages",
          let: { pid: "$_id" },
          pipeline: [
            { $match: { $expr: { $eq: ["$product_id", "$$pid"] } } },
            { $sort: { order: 1 } },
          ],
          as: "allImages",
        },
      },
    ]);
    if (productlist?.length) {
      productlist = await enrichProductsForPublicShopListing(productlist, {
        ProductMetalComponents,
        ProductVariantMetalDetails,
      });
    }
    productlist = (productlist || []).map((p) => ({
      productName: p.productName,
      seo: p.seo,
      price: p.listingGrandTotal ?? 0,
      listingSellingPrice: p.listingSellingPrice ?? p.listingGrandTotal ?? 0,
      listingMrp: p.listingMrp ?? 0,
      allImages: p.allImages,
      defaultListingImage: p.defaultListingImage,
    }));
    res.json({
      variant: "success",
      productlist: productlist,
      categoriesList: categoriesList
    })
  }
  catch(err){
    res.json({
      messagge: "Error: " + err,
      variant: "error",
    })
  }
}

exports.getAdminDashboardData = async(req,res)=>{
  try{
    const {
        startDate,
        endDate
    } = req.body
    var matchQuery = {};
    if(startDate){
        matchQuery["createdAt"] = {$gte:moment(startDate).toDate()}
    }
    if(endDate){
        if(matchQuery.createdAt){
            matchQuery["createdAt"]["$lte"]=moment(endDate).toDate()
        }
        else
            matchQuery["createdAt"] = {$lte:moment(endDate).toDate()}
    }
    var productsCount = await Products.countDocuments({...matchQuery,isDeleted:{$ne:true}});
    var CategoryCount = await Categories.countDocuments(matchQuery);
      var ordersDetails = await Orders.aggregate([
        {$match:matchQuery},
        {
          $group: { _id: null, sales: { $sum: "$finalPrice" }, count:{$sum:1}, couponDiscount: { $sum: "$couponDiscount" } }
        }
      ]);
    var customersCount = await Customers.countDocuments(matchQuery);

    // Sum product-level discounts from OrderProducts
    const orderIds = await Orders.distinct("_id", matchQuery);
    const productDiscountAgg = await OrderProducts.aggregate([
      { $match: { order: { $in: orderIds } } },
      { $group: { _id: null, total: { $sum: "$overalldiscount" } } }
    ]);
    // const totalDiscount = (ordersDetails?.[0]?.couponDiscount || 0);
    const totalDiscount = (productDiscountAgg?.[0]?.total || 0);
    // Payment analytics (success/failure rate)
    const paymentAgg = await OrderPayment.aggregate([
      { $match: matchQuery },
      { $group: { _id: "$paymentGatewayStatus", count: { $sum: 1 } } },
    ]);
    const paymentCounts = (Array.isArray(paymentAgg) ? paymentAgg : []).reduce(
      (acc, x) => {
        const key = String(x?._id || "").toLowerCase();
        acc[key] = (acc[key] || 0) + (Number(x?.count) || 0);
        return acc;
      },
      {}
    );
    const paymentSuccessCount = paymentCounts.success || 0;
    const paymentFailureCount = paymentCounts.failed || 0;
    const paymentTotalConsidered = paymentSuccessCount + paymentFailureCount;
    const paymentSuccessRate =
      paymentTotalConsidered > 0
        ? (paymentSuccessCount / paymentTotalConsidered) * 100
        : 0;
    const paymentFailureRate =
      paymentTotalConsidered > 0
        ? (paymentFailureCount / paymentTotalConsidered) * 100
        : 0;

    var stats={
      products:productsCount,
      orders:ordersDetails?.[0]?.count?ordersDetails?.[0]?.count:0,
      customers:customersCount,
      sales:ordersDetails?.[0]?.sales?ordersDetails?.[0]?.sales:0,
      discount:totalDiscount,
      categories:CategoryCount,
      paymentSuccessCount,
      paymentFailureCount,
      paymentSuccessRate: Number(paymentSuccessRate.toFixed(2)),
      paymentFailureRate: Number(paymentFailureRate.toFixed(2)),
    };
    res.json({
      success:true,
      stats: stats
    })
  }
  catch(error){
    res.json({
      success:false,
      message:error.message
    })
  }
}

function normalizeBoolean(value, fallback = false) {
  if (value === true || value === false) return value;
  if (value == null) return fallback;
  const s = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "y"].includes(s)) return true;
  if (["0", "false", "no", "n"].includes(s)) return false;
  return fallback;
}

function normalizeString(value) {
  if (value == null) return "";
  return String(value).trim();
}

function parseJsonMaybe(value) {
  if (value == null) return null;
  if (typeof value === "object") return value;
  const s = String(value).trim();
  if (!s) return null;
  const first = s[0];
  if (first !== "[" && first !== "{") return null;
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

function parseArrayField(value) {
  // Accept JSON array: ["a","b"] OR pipe separated: a|b OR comma separated: a,b
  if (value == null) return [];
  if (Array.isArray(value)) return value;
  const json = parseJsonMaybe(value);
  if (Array.isArray(json)) return json;
  const s = String(value).trim();
  if (!s) return [];
  const sep = s.includes("|") ? "|" : ",";
  return s
    .split(sep)
    .map((x) => x.trim())
    .filter(Boolean);
}

function parseNumber(value, fallback = null) {
  if (value == null || value === "") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function generateSeoFromName(productName) {
  return String(productName || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function resolveCategoryId(row) {
  const rawId = normalizeString(
    row.categories_id || row.categoryId || row.category_id,
  );
  if (rawId && mongoose.Types.ObjectId.isValid(rawId)) {
    return rawId;
  }
  const title = normalizeString(
    row.category || row.categoryName || row.Category,
  );
  if (!title) return null;
  const cat = await Categories.findOne({
    title: { $regex: new RegExp(`^${escapeRegex(title)}$`, "i") },
  })
    .select("_id")
    .lean();
  return cat?._id || null;
}

function buildProductPayloadFromCsvRow(row, created_user) {
  const productName = normalizeString(
    row.productName || row.ProductName || row.name,
  );
  let seo = normalizeString(row.seo || row.Seo || row.seoUrl);
  if (!seo && productName) {
    seo = generateSeoFromName(productName);
  }
  const priceType =
    normalizeString(row.priceType || row.PriceType || "distributed") ||
    "distributed";
  const productType = normalizeBoolean(row.productType ?? row.ProductType, false);
  const isActive = normalizeBoolean(row.isActive, false);
  const isApproved = normalizeBoolean(row.isApproved, false);
  const features = parseArrayField(row.features || row.Features);
  const shopFor = parseArrayField(row.shopFor || row.ShopFor);
  const artificialRaw = normalizeString(
    row.artificialReal || row.ArtificialReal,
  ).toLowerCase();
  const artificialReal =
    artificialRaw === "artificial" || artificialRaw === "real"
      ? artificialRaw
      : "real";

  return {
    productName,
    seo,
    priceType,
    productType,
    isActive,
    isApproved,
    features,
    shopFor,
    artificialReal,
    created_user,
    isDeleted: false,
    warranty: parseNumber(row.warranty, undefined),
    warrantyUnit: row.warrantyUnit || row.warranty_unit,
    productCare:
      row.productCare || row.product_care || row.ProductCare,
    description: row.description,
    styleNo: row.styleNo || row.style_no,
    note: row.note,
  };
}

function csvProductGroupKey(row) {
  const key = normalizeString(
    row.importGroup ||
      row.productGroup ||
      row.productName ||
      row.ProductName ||
      row.name,
  );
  return key ? key.toLowerCase() : "";
}

/** Merge rows of the same product; later non-empty cells override earlier ones. */
function mergeCsvRowsForProduct(rows) {
  const merged = {};
  for (const row of rows) {
    for (const [k, v] of Object.entries(row)) {
      if (k.startsWith("_")) continue;
      if (v != null && String(v).trim() !== "") {
        merged[k] = v;
      }
    }
  }
  return merged;
}

function groupCsvRecords(records) {
  const map = new Map();
  for (let i = 0; i < records.length; i++) {
    const row = { ...(records[i] || {}), _rowNumber: i + 2 };
    const key = csvProductGroupKey(row);
    if (!key) {
      if (!map.has("")) map.set("", []);
      map.get("").push(row);
      continue;
    }
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  }
  return map;
}

function csvVariantTypeName(row) {
  return normalizeString(
    row.variantType ||
      row.variant_type ||
      row.type ||
      row.Type ||
      row.metalType ||
      row.metalTypeName,
  );
}

function isArtificialMetalName(name) {
  return /^artificial$/i.test(String(name || "").trim());
}

async function resolveMetalTypeByName(typeName) {
  const raw = normalizeString(typeName);
  if (!raw) return null;
  return Metals.findOne({
    name: { $regex: new RegExp(`^${escapeRegex(raw)}$`, "i") },
  })
    .select("_id name")
    .lean();
}

async function resolveMetalPurityId(metalId, purityName) {
  const raw = normalizeString(purityName);
  if (!raw || !metalId) return null;
  const doc = await MetalPurity.findOne({
    metal: metalId,
    name: { $regex: new RegExp(`^${escapeRegex(raw)}$`, "i") },
  })
    .select("_id")
    .lean();
  return doc?._id || null;
}

async function resolveMetalColorId(colorName) {
  const raw = normalizeString(colorName);
  if (!raw) return null;
  let doc = await MetalColors.findOne({
    name: { $regex: new RegExp(`^${escapeRegex(raw)}$`, "i") },
  })
    .select("_id")
    .lean();
  if (doc) return doc._id;
  const dash = raw.indexOf(" - ");
  if (dash > 0) {
    const suffix = raw.slice(dash + 3).trim();
    if (suffix) {
      doc = await MetalColors.findOne({
        name: { $regex: new RegExp(`^${escapeRegex(suffix)}$`, "i") },
      })
        .select("_id")
        .lean();
      if (doc) return doc._id;
    }
  }
  return null;
}

/**
 * Build one productMetalComponents row from CSV variant columns.
 * Returns null if type is missing or does not match any metal in DB.
 */
async function buildMetalComponentFromCsvRow(row, productId, created_user) {
  const typeName = csvVariantTypeName(row);
  if (!typeName) return null;

  const metal = await resolveMetalTypeByName(typeName);
  if (!metal?._id) return null;

  const component = {
    created_user,
    product: productId,
    metalType: metal._id,
    componentType: "metal",
    componentSize: normalizeString(
      row.variantSize ||
        row.variant_size ||
        row.componentSize ||
        row.size ||
        row.Size,
    ),
    componentQty: parseNumber(
      row.variantQty ??
        row.variant_qty ??
        row.componentQty ??
        row.qty ??
        row.Qty,
      1,
    ),
  };

  if (!isArtificialMetalName(metal.name)) {
    const purityName = normalizeString(
      row.variantPurity || row.variant_purity || row.purity || row.Purity,
    );
    if (purityName) {
      const purityId = await resolveMetalPurityId(metal._id, purityName);
      if (purityId) component.metalPurity = purityId;
    }
  }

  const colorName = normalizeString(
    row.variantColor || row.variant_color || row.color || row.Color,
  );
  if (colorName) {
    const colorId = await resolveMetalColorId(colorName);
    if (colorId) component.metalColor = colorId;
  }

  component.isDefault = normalizeBoolean(
    row.isDefault ?? row.is_default ?? row.default ?? row.Default,
    false,
  );

  return component;
}

/** Same discount rules as admin addEdit calculateRowPrice. */
function calculateCsvRowPrice({ price, discount, discountType, finalPrice }) {
  const p = Math.round(Number(price) || 0);
  const fpRaw = finalPrice;
  if (fpRaw != null && fpRaw !== "") {
    return { price: p, finalPrice: Math.round(Number(fpRaw) || 0) };
  }
  let fp = p;
  const d = Number(discount) || 0;
  const dt = String(discountType || "percent").toLowerCase();
  if (d > 0) {
    if (dt === "percent") fp = Math.round(p * (1 - d / 100));
    else fp = Math.round(p - d);
  }
  return { price: p, finalPrice: fp };
}

function buildMetalDetailFromCsvRow(row, created_user) {
  const weight = parseNumber(
    row.variantWeight ??
      row.variant_weight ??
      row.metalWeight ??
      row.metal_weight,
    undefined,
  );
  const discountType =
    normalizeString(
      row.variantDiscountType || row.variant_discount_type || row.discountType,
    ) || "percent";
  const discount = parseNumber(
    row.variantDiscount ?? row.variant_discount ?? row.discount,
    0,
  );
  const priceRaw = parseNumber(
    row.variantPrice ?? row.variant_price ?? row.metalPrice,
    0,
  );
  const { price, finalPrice } = calculateCsvRowPrice({
    price: priceRaw,
    discount,
    discountType,
    finalPrice:
      row.variantFinalPrice ??
      row.variant_final_price ??
      row.metalFinalPrice,
  });

  const detail = {
    created_user,
    price,
    discount,
    discountType,
    priceType: "fixed",
    finalPrice,
  };
  if (weight != null) {
    detail.weight = weight;
    detail.weightUnit =
      normalizeString(
        row.variantWeightUnit ||
          row.variant_weight_unit ||
          row.weightUnit ||
          row.weight_unit,
      ) || "gm";
  }
  return detail;
}

async function resolveTaxTypeByName(name) {
  const raw = normalizeString(name);
  if (!raw) return null;
  let doc = await TaxTypes.findOne({
    name: { $regex: new RegExp(`^${escapeRegex(raw)}$`, "i") },
    isActive: { $ne: false },
  }).lean();
  if (doc) return doc;
  const beforeParen = raw.match(/^(.+?)\s*\(/);
  if (beforeParen?.[1]) {
    doc = await TaxTypes.findOne({
      name: { $regex: new RegExp(`^${escapeRegex(beforeParen[1].trim())}$`, "i") },
      isActive: { $ne: false },
    }).lean();
  }
  return doc || null;
}

function sumMetalDetailTotals(metalDetails) {
  return (metalDetails || []).reduce(
    (acc, row) => ({
      price: acc.price + (Number(row?.price) || 0),
      finalPrice: acc.finalPrice + (Number(row?.finalPrice) || 0),
    }),
    { price: 0, finalPrice: 0 },
  );
}

/** SKU row: dimensions, making, totals, tax (Price Details). */
function buildVariantPayloadFromCsvGroup(
  mergedRow,
  productId,
  created_user,
  metalTotals,
  taxDoc,
) {
  const productCode = normalizeString(
    mergedRow.productCode || mergedRow.product_code || mergedRow.ProductCode,
  );
  if (!productCode) return null;

  const totalWeight = parseNumber(
    mergedRow.totalWeight ?? mergedRow.TotalWeight ?? mergedRow.total_weight,
    undefined,
  );
  const width = parseNumber(
    mergedRow.productWidth ?? mergedRow.width ?? mergedRow.Width,
    undefined,
  );
  const length = parseNumber(
    mergedRow.productLength ?? mergedRow.length ?? mergedRow.Length,
    undefined,
  );
  const height = parseNumber(
    mergedRow.productHeight ?? mergedRow.height ?? mergedRow.Height,
    undefined,
  );

  const makingDiscountType =
    normalizeString(
      mergedRow.makingDiscountType ||
        mergedRow.making_discount_type ||
        mergedRow.makingDiscountUnit,
    ) || "percent";
  const makingCalc = calculateCsvRowPrice({
    price: parseNumber(
      mergedRow.makingPrice ?? mergedRow.making_price ?? mergedRow.makingCharges,
      0,
    ),
    discount: parseNumber(
      mergedRow.makingDiscount ?? mergedRow.making_discount,
      0,
    ),
    discountType: makingDiscountType,
    finalPrice:
      mergedRow.makingFinalPrice ??
      mergedRow.making_final_price ??
      mergedRow.makingFinal,
  });

  const metalSum = metalTotals || { price: 0, finalPrice: 0 };
  let totalPrice = parseNumber(
    mergedRow.totalPrice ?? mergedRow.total_price ?? mergedRow.price,
    null,
  );
  let totalFinalPrice = parseNumber(
    mergedRow.totalFinalPrice ??
      mergedRow.total_final_price ??
      mergedRow.finalPrice ??
      mergedRow.final_price,
    null,
  );
  if (totalPrice == null) {
    totalPrice = metalSum.price + makingCalc.price;
  }
  if (totalFinalPrice == null) {
    totalFinalPrice = metalSum.finalPrice + makingCalc.finalPrice;
  }
  totalPrice = Math.round(totalPrice);
  totalFinalPrice = Math.round(totalFinalPrice);

  let gstAmount = parseNumber(
    mergedRow.gst ?? mergedRow.taxRs ?? mergedRow.taxAmount ?? mergedRow.tax_amount,
    null,
  );
  const taxOverride = parseNumber(
    mergedRow.taxValue ?? mergedRow.taxPercent ?? mergedRow.tax_percent,
    null,
  );

  const payload = {
    created_user,
    product: productId,
    productCode,
    quantity: parseNumber(mergedRow.quantity ?? mergedRow.Quantity, 0) || 0,
    price: totalPrice,
    discount: 0,
    finalPrice: totalFinalPrice,
    gst: 0,
    grandTotal: 0,
    discountType: "",
    totalWeightUnit:
      normalizeString(
        mergedRow.totalWeightUnit ||
          mergedRow.total_weight_unit ||
          mergedRow.totalWeight_unit,
      ) || "gm",
    widthUnit:
      normalizeString(
        mergedRow.widthUnit ||
          mergedRow.productWidthUnit ||
          mergedRow.width_unit,
      ) || "cm",
    lengthUnit:
      normalizeString(
        mergedRow.lengthUnit ||
          mergedRow.productLengthUnit ||
          mergedRow.length_unit,
      ) || "cm",
    heightUnit:
      normalizeString(
        mergedRow.heightUnit ||
          mergedRow.productHeightUnit ||
          mergedRow.height_unit,
      ) || "cm",
    making: {
      priceType: "fixed",
      price: makingCalc.price,
      discount: parseNumber(
        mergedRow.makingDiscount ?? mergedRow.making_discount,
        0,
      ),
      discountType: makingDiscountType,
      finalPrice: makingCalc.finalPrice,
    },
  };

  if (totalWeight != null) payload.totalWeight = totalWeight;
  if (width != null) payload.width = width;
  if (length != null) payload.length = length;
  if (height != null) payload.height = height;

  if (taxDoc?._id) {
    payload.taxType = taxDoc._id;
    payload.taxName = taxDoc.name;
    payload.taxValueType =
      taxDoc.valueType === "fixed" ? "fixed" : "percent";
    payload.taxValue =
      taxOverride != null ? taxOverride : Number(taxDoc.defaultValue) || 0;
    if (gstAmount == null) {
      gstAmount = computeTaxAmount(totalFinalPrice, {
        defaultValue: payload.taxValue,
        valueType: payload.taxValueType,
      });
    }
  } else if (gstAmount == null) {
    gstAmount = 0;
  }

  payload.gst = Math.round(gstAmount || 0);
  const grandOverride = parseNumber(
    mergedRow.grandTotal ?? mergedRow.grand_total ?? mergedRow.GrandTotal,
    null,
  );
  payload.grandTotal =
    grandOverride != null
      ? Math.round(grandOverride)
      : Math.round(totalFinalPrice + payload.gst);

  return payload;
}

/**
 * CSV import endpoint.
 * Expects multipart/form-data with `file` (CSV).
 */
exports.importCsv = async (req, res) => {
  if (!roleCanAdd(req.user, roleTitle)) {
    return forbidden403(res);
  }

  if (!req.file?.buffer) {
    return res.status(400).json({
      messagge: "CSV file is required (field name: file)",
      variant: "error",
    });
  }

  let records;
  try {
    const csvText = req.file.buffer.toString("utf8");
    records = parseCsv(csvText, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      bom: true,
    });
  } catch (e) {
    return res.status(400).json({
      messagge: "Invalid CSV format",
      variant: "error",
      error: String(e?.message || e),
    });
  }

  if (!Array.isArray(records) || records.length === 0) {
    return res.status(400).json({
      messagge: "CSV has no rows",
      variant: "error",
    });
  }

  const created_user = { name: req.user?.name, id: req.user?._id };
  const groups = groupCsvRecords(records);

  const results = {
    totalRows: records.length,
    totalProducts: groups.size,
    created: 0,
    failed: 0,
    variantComponentsAdded: 0,
    variantComponentsSkipped: 0,
    errors: [],
    createdIds: [],
    createdNames: [],
  };

  for (const [, groupRows] of groups) {
    const mergedRow = mergeCsvRowsForProduct(groupRows);
    const rowNumber = groupRows[0]?._rowNumber ?? 2;
    const rowNumbers = groupRows.map((r) => r._rowNumber).join(", ");

    const payload = buildProductPayloadFromCsvRow(mergedRow, created_user);
    const { productName, seo, priceType } = payload;

    if (!productName) {
      results.failed += 1;
      results.errors.push({
        row: rowNumber,
        rows: rowNumbers,
        message: "Missing required field: productName",
        data: { productName },
      });
      continue;
    }

    const categories_id = await resolveCategoryId(mergedRow);
    if (categories_id) {
      payload.categories_id = categories_id;
    }

    const session = await mongoose.startSession();
    try {
      session.startTransaction();

      const doc = await new Products(payload).save({ session });

      const savedMetalComponents = [];
      const metalDetailsForVariant = [];
      const pendingMetalComponents = [];
      const pendingMetalDetails = [];

      for (const row of groupRows) {
        const typeName = csvVariantTypeName(row);
        if (!typeName) continue;

        const metalComponent = await buildMetalComponentFromCsvRow(
          row,
          doc._id,
          created_user,
        );
        if (metalComponent) {
          pendingMetalComponents.push(metalComponent);
          pendingMetalDetails.push(buildMetalDetailFromCsvRow(row, created_user));
          results.variantComponentsAdded += 1;
        } else {
          results.variantComponentsSkipped += 1;
          results.errors.push({
            row: row._rowNumber,
            rows: String(row._rowNumber),
            message: `Variant skipped: type "${typeName}" not found in database`,
            data: { productName, variantType: typeName },
          });
        }
      }

      const normalizedMetalComponents = ensureSingleDefaultMetalComponent(
        pendingMetalComponents,
      );
      for (let idx = 0; idx < normalizedMetalComponents.length; idx++) {
        const savedComponent = await new ProductMetalComponents(
          normalizedMetalComponents[idx],
        ).save({ session });
        savedMetalComponents.push(savedComponent);
        metalDetailsForVariant.push(pendingMetalDetails[idx]);
      }

      const metalTotals = sumMetalDetailTotals(metalDetailsForVariant);
      const taxDoc = await resolveTaxTypeByName(
        mergedRow.taxType ||
          mergedRow.taxName ||
          mergedRow.tax ||
          mergedRow.TaxType,
      );

      const variantPayload = buildVariantPayloadFromCsvGroup(
        mergedRow,
        doc._id,
        created_user,
        metalTotals,
        taxDoc,
      );
      if (variantPayload) {
        const variantDoc = await new ProductVariants(variantPayload).save({
          session,
        });
        for (let idx = 0; idx < savedMetalComponents.length; idx++) {
          await new ProductVariantMetalDetails({
            ...metalDetailsForVariant[idx],
            variant: variantDoc._id,
            component: savedMetalComponents[idx]._id,
          }).save({ session });
        }
      }

      await session.commitTransaction();
      results.created += 1;
      results.createdIds.push(String(doc._id));
      results.createdNames.push(String(productName).trim());
    } catch (e) {
      await session.abortTransaction().catch(() => {});
      results.failed += 1;
      let msg = String(e?.message || e);
      if (e?.code === 11000) {
        const key = e?.keyPattern ? Object.keys(e.keyPattern).join(", ") : "";
        msg = key
          ? `Duplicate value for unique field(s): ${key}. Use a new productName, seo, or productCode.`
          : "Duplicate productName, seo, or productCode (unique constraint)";
      }
      results.errors.push({
        row: rowNumber,
        rows: rowNumbers,
        message: msg,
        data: { productName, seo, priceType },
      });
    } finally {
      session.endSession();
    }
  }

  const hasIssues = results.failed > 0 || results.variantComponentsSkipped > 0;

  if (results.created > 0) {
    const safeNames = results.createdNames
      .map((n) => String(n || "").trim())
      .filter(Boolean)
      .map((n) => `"${n.replaceAll('"', '\\"')}"`);
    const nameList = safeNames.join(", ");
    await logActivity({
      req,
      action: "product_imported",
      entityType: "product",
      description: `Added new products - ${nameList}`,
      metadata: {
        created: results.created,
        totalRows: results.totalRows,
        failed: results.failed,
        createdNames: results.createdNames,
      },
    });
  }

  return res.json({
    variant: hasIssues ? "warning" : "success",
    messagge: `Imported ${results.created} product(s) from ${results.totalRows} row(s). Variant components added: ${results.variantComponentsAdded}${results.variantComponentsSkipped ? `, skipped: ${results.variantComponentsSkipped}` : ""}.`,
    ...results,
  });
};

export default exports;

