import express from "express";
import passport from "passport";

import Wishlist from "../models/wishlist.model.js";
import Products from "../models/products.model.js";
import ProductVariants from "../models/productVariants.model.js";
import ProductMetalComponents from "../models/productMetalComponents.model.js";
import ProductVariantMetalDetails from "../models/productVariantMetalDetails.model.js";
import productPrice from "../utils/productPrice.js";
import {
  applyWishlistVariantDisplayCached,
  loadMetalDetailsByVariantIds,
  resolveDefaultMetalComponentId,
} from "../utils/listingPrice.js";
import { loadInventoryBindingLabels } from "../utils/metalComponentStock.js";

const { createPriceDetailsContext, getPriceDetailsWithContext } = productPrice;

const router = express.Router();
const exports = {};

const title = "Wishlist";
const roleTitle = "wishlist";

// get all items
// SECURITY: this endpoint is exposed to the user-facing app at `GET /wishlist`,
// so it MUST scope the query to the requesting customer. Previously this
// returned every wishlist row in the database, which caused user A's items
// to appear in user B's wishlist after a re-login.
exports.getAll = (req, res) => {
    const rolesControl = req.user.isActive;
    if (rolesControl) {
      const customerId = req.user._id;
      if (!customerId) {
        return res.status(401).json({
          messagge: "Unauthorized",
          variant: "error",
        });
      }
      Wishlist.find({ customer_id: customerId })
        .then((data) => {
          res.json(data);
        })
        .catch((err) =>
          res.json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else {
      res.status(403).json({
        message: {
          messagge: "Your account not active!",
          variant: "error",
        },
      });
    }
  }

// post new items
exports.add = async (req, res) => {
    const rolesControl = req.user.isActive;
    if (rolesControl) {
      try {
        const wishlistData = { ...req.body };
        const user = req.user;

        if (!wishlistData.metalComponent && wishlistData.product_id) {
          const components = await ProductMetalComponents.find({
            product: wishlistData.product_id,
          })
            .sort({ createdAt: 1 })
            .lean();
          const defaultMc = resolveDefaultMetalComponentId(components);
          if (defaultMc) wishlistData.metalComponent = defaultMc;
        }

        const existingQuery = {
          customer_id: user,
          selectedVariant: wishlistData.selectedVariant,
        };
        if (wishlistData.metalComponent) {
          existingQuery.metalComponent = wishlistData.metalComponent;
        } else {
          existingQuery.$or = [
            { metalComponent: null },
            { metalComponent: { $exists: false } },
          ];
        }
        const existing = await Wishlist.findOne(existingQuery).lean();
        if (existing) {
          return res.json({
            messagge: title + " Added",
            variant: "success",
          });
        }

        await new Wishlist({
          customer_id: user,
          ...wishlistData,
        }).save();

        return res.json({
          messagge: title + " Added",
          variant: "success",
        });
      } catch (err) {
        return res.json({
          messagge: " Error: " + err,
          variant: "error",
        });
      }
    } else {
      res.status(403).json({
        message: {
          messagge: "Your account not active!",
          variant: "error",
        },
      });
    }
  }

function normalizeWishlistLine(line) {
  const selectedVariant =
    line?.selectedVariant != null ? String(line.selectedVariant) : "";
  const metalComponent =
    line?.metalComponent != null && String(line.metalComponent).trim()
      ? String(line.metalComponent).trim()
      : "";
  return { selectedVariant, metalComponent };
}

function productIdFromVariant(variant) {
  if (!variant?.product) return null;
  return variant.product._id != null
    ? String(variant.product._id)
    : String(variant.product);
}

function resolveWishlistMetalComponentId(line, variant, componentsByProductId) {
  let mcId = line.metalComponent || null;
  const productId = productIdFromVariant(variant);
  const components = productId ? componentsByProductId.get(productId) || [] : [];
  if (!mcId && components.length) {
    mcId = resolveDefaultMetalComponentId(components);
  }
  return { mcId, components };
}

async function enrichWishlistLines(rawLines) {
  const lines = (rawLines ?? [])
    .map(normalizeWishlistLine)
    .filter((line) => line.selectedVariant);

  if (lines.length === 0) return [];

  const uniqueVariantIds = [...new Set(lines.map((l) => l.selectedVariant))];

  const [variants, priceCtx, metalDetailsByVariantId] = await Promise.all([
    ProductVariants.find({ _id: { $in: uniqueVariantIds } }).populate({
      path: "product",
      populate: { path: "allImages" },
    }),
    createPriceDetailsContext(uniqueVariantIds),
    loadMetalDetailsByVariantIds(uniqueVariantIds, ProductVariantMetalDetails),
  ]);

  const variantById = new Map(variants.map((v) => [String(v._id), v]));

  const productIds = [
    ...new Set(variants.map(productIdFromVariant).filter(Boolean)),
  ];
  const [allComponents, productRatingRows] = await Promise.all([
    productIds.length
      ? ProductMetalComponents.find({ product: { $in: productIds } })
          .sort({ createdAt: 1 })
          .lean()
      : [],
    productIds.length
      ? Products.find({ _id: { $in: productIds } }, { ratings: 1, reviews: 1 }).lean()
      : [],
  ]);
  const componentsByProductId = new Map();
  for (const row of allComponents) {
    const pid = String(row.product);
    if (!componentsByProductId.has(pid)) componentsByProductId.set(pid, []);
    componentsByProductId.get(pid).push(row);
  }
  const ratingsByProductId = new Map(
    productRatingRows.map((row) => [String(row._id), row]),
  );

  const bindingKeys = [];
  for (const line of lines) {
    const variant = variantById.get(line.selectedVariant);
    if (!variant) continue;
    const { mcId } = resolveWishlistMetalComponentId(
      line,
      variant,
      componentsByProductId,
    );
    if (mcId) bindingKeys.push(`metal:${mcId}`);
  }
  const labelByKey = await loadInventoryBindingLabels(bindingKeys);

  const productDetails = [];
  for (const line of lines) {
    const variant = variantById.get(line.selectedVariant);
    if (!variant) continue;

    const entry = JSON.parse(JSON.stringify(variant));
    entry.productImages = [];

    const productId = productIdFromVariant(variant);
    if (productId && entry.product && typeof entry.product === "object") {
      const ratingRow = ratingsByProductId.get(productId);
      if (ratingRow) {
        entry.product.ratings = ratingRow.ratings ?? 0;
        entry.product.reviews = ratingRow.reviews ?? 0;
      }
    }

    const { mcId, components } = resolveWishlistMetalComponentId(
      line,
      variant,
      componentsByProductId,
    );
    const metalDetails = metalDetailsByVariantId.get(line.selectedVariant) || [];

    const applied = mcId
      ? applyWishlistVariantDisplayCached(
          entry,
          variant,
          mcId,
          metalDetails,
          components,
          priceCtx,
        )
      : false;

    if (!applied) {
      const { priceDetails, offerDetails } = getPriceDetailsWithContext(variant, priceCtx);
      entry.priceDetails = priceDetails;
      entry.offerDetails = offerDetails;
      entry.productImages = [];
    }

    if (mcId) {
      const finishLabel = labelByKey.get(`metal:${mcId}`) || "";
      if (finishLabel) entry.finishLabel = finishLabel;
      entry.wishlistMetalComponent = mcId;
    }

    productDetails.push(entry);
  }

  return productDetails;
}

// Full wishlist page payload: lightweight items + enriched product cards.
exports.getProducts = async (req, res) => {
  const rolesControl = req.user?.isActive;
  if (!rolesControl) {
    return res.status(403).json({
      message: {
        messagge: "Your account not active!",
        variant: "error",
      },
    });
  }

  const customerId = req.user._id;
  if (!customerId) {
    return res.status(401).json({
      messagge: "Unauthorized",
      variant: "error",
    });
  }

  try {
    const items = await Wishlist.find({ customer_id: customerId }).lean();
    const products = await enrichWishlistLines(items);
    return res.json({ items, products });
  } catch (err) {
    return res.status(500).json({
      messagge: "Error: " + err,
      variant: "error",
    });
  }
};
// fetch data by id
exports.getId = (req, res) => {
    const rolesControl = req.user.isActive;
    if (rolesControl) {
      Wishlist.findById(req.params.id)
        .then((data) => res.json(data))
        .catch((err) =>
          res.status(400).json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else {
      res.status(403).json({
        message: {
          messagge: "Your account not active!",
          variant: "error",
        },
      });
    }
  }

// fetch data by id
exports.getCustomerId = (req, res) => {
    const rolesControl = req.user.isActive;

    if (rolesControl) {
      Wishlist.find({ customer_id: req.params.id })
        .then((data) => res.json(data))
        .catch((err) =>
          res.status(400).json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else {
      res.status(403).json({
        message: {
          messagge: "Your account not active!",
          variant: "error",
        },
      });
    }
  }

  // update data by customer id
exports.addCustomerId = async (req, res) => {
  const rolesControl = req.user.isActive;
  if (rolesControl) {
    try{
      var oldWishlist = await Wishlist.find({ customer_id: req.user });
      var newWishlist = req.body;

      for(const newProduct of newWishlist){
        var productExists = oldWishlist.find((product)=>product.selectedVariant == newProduct.selectedVariant)
        if(!productExists){
          var addedWishlist = await new Wishlist({
            customer_id: req.user,
            ...newProduct
          }).save();
        }
      }
      var finalWishlist = await Wishlist.find({ customer_id: req.user });
      return res.json({
        success: true,
        data: finalWishlist
      })
    }
    catch(error){
      console.error(error)
      return res.status(200).json({
        success: false,
        message: "Please try again after some time"
      });
    }
  } else {
    res.status(403).json({
      message: {
        messagge: "Your account not active!",
        variant: "error",
      },
    });
  }
}

// delete data by id
// The route is already protected by passport JWT, so `req.user` is guaranteed
// to be present here. Use the JWT-resolved user instead of `req.isAuthenticated()`,
// which always returns false when sessions are disabled.
exports.deleteVariantId = (req, res) => {
    const customerId = req.user?._id;
    if (!customerId) {
      return res.status(401).json({
        messagge: "Unauthorized",
        variant: "error",
      });
    }
    const deleteQuery = {
      customer_id: customerId,
      selectedVariant: req.params.variantId,
    };
    const metalComponent =
      req.query.metalComponent != null ? String(req.query.metalComponent).trim() : "";
    if (metalComponent) {
      deleteQuery.metalComponent = metalComponent;
    } else {
      deleteQuery.$or = [
        { metalComponent: null },
        { metalComponent: { $exists: false } },
      ];
    }

    Wishlist.deleteOne(deleteQuery)
      .then(() =>
        res.json({
          messagge: title + " Deleted",
          variant: "info",
        })
      )
      .catch((err) =>
        res.json({
          messagge: "Error: " + err,
          variant: "error",
        })
      );
  }

// update data by id
exports.update = (req, res) => {
    const rolesControl = req.user.isActive;

    if (rolesControl) {
      Wishlist.findByIdAndUpdate(req.params.id, req.body)
        .then(() =>
          res.json({
            messagge: title + " Update",
            variant: "success",
          })
        )
        .catch((err) =>
          res.json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else {
      res.status(403).json({
        message: {
          messagge: "Your account not active!",
          variant: "error",
        },
      });
    }
  }

export default exports;

