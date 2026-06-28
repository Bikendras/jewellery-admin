import mongoose from "mongoose";

import ProductInventory from "../models/productInventory.model.js";
import ProductVariants from "../models/productVariants.model.js";
import Products from "../models/products.model.js";
import {
  parseBindingKey,
  getAvailableQtyForBinding,
  isComponentBindingKey,
  netInventoryByBindingKey,
  repairLegacyMetalBaselines,
} from "../utils/metalComponentStock.js";
import ProductMetalComponents from "../models/productMetalComponents.model.js";
import { logActivity } from "../utils/activityLogger.js";
import {
  getInventoryActivityContext,
  inventoryAddedDescription,
  inventoryRemovedDescription,
} from "../utils/productActivityLabels.js";

const PRODUCT_INVENTORY_POPULATE = [
  {
    path: "productMetalComponents",
    populate: ["metalType", "metalPurity", "metalColor"],
  },
  {
    path: "productStoneComponents",
    populate: [
      "stoneType",
      "stoneColor",
      { path: "stoneVariants", populate: ["variantMaster", "variantValue"] },
    ],
  },
  {
    path: "productDiamondComponents",
    populate: [
      { path: "diamondVariants", populate: ["variantMaster", "variantValue"] },
    ],
  },
  {
    path: "variant_products",
    select: "productCode quantity variantCombination",
    populate: {
      path: "variantCombination",
      select: "name value variant",
      populate: { path: "variant", select: "name" },
    },
  },
];

const exports = {};

const title = "Products";
const roleTitle = "products";

  /* // get all items
  exports.getAll = async (req, res) => {
    try{
        var inventoryList =await ProductInventory.aggregate([
            {$group: { 
                _id: "$variant",
                net:{
                    $sum:{$cond: [{$eq:["$transactionType","cr"]},"$quantity",{$multiply: ["$quantity", -1]}]}
                }
            }}, 
            {$lookup: {
                   from: "productvariants",
                   localField: "_id",
                   foreignField: "_id",
                   as: "variantDetails"
                 }
            },
            {
                $unwind: {path:"$variantDetails"}
            },
            {$lookup: {
                   from: "products",
                   localField: "variantDetails.product",
                   foreignField: "_id",
                   as: "productDetails"
                 }
            },
            {
                $unwind: {path:"$productDetails"}
            },
            {
                $project:{
                    productCode: "$variantDetails.productCode",
                    quantity: "$net",
                    productName: "$productDetails.productName",
                    product: "$productDetails._id",
                    variant: "$variantDetails._id"
                }
            }
        ]);
        res.json(inventoryList);
    }
    catch(error){
        res.json({
            messagge: "Error: " + error,
            variant: "error",
          })
    }
    
  } */

  // get all items
  exports.getAll = async (req, res) => {
    try{
        var inventoryList = await ProductVariants.find({})
                            .populate({path:"product", select:"productName isDeleted", populate:["allImages"]});
        res.json(inventoryList);
    }
    catch(error){
        res.json({
            messagge: "Error: " + error,
            variant: "error",
          })
    }
    
  }

  exports.markImportant = async (req, res) => {
    try{
      var productVariantId = req.params.id;
        var productVariant = await ProductVariants.findOne({_id:productVariantId});
        if(productVariant){
          var isImportant = productVariant.inventoryMarkAsImportant;
          await ProductVariants.updateOne(
            {_id:productVariantId},
            {
              $set:{
                inventoryMarkAsImportant: isImportant? false : true
              }
            }
          );
          return res.json({
            messagge: "Updated Successfully",
            variant: "success",
          }); 
        }
        return res.json({
          messagge: "Error: Sorry, no product found",
          variant: "error",
        })
    }
    catch(error){
        res.json({
            messagge: "Error: " + error,
            variant: "error",
          })
    }
    
  }

  exports.addNote = async (req, res) => {
    try{
      var productVariantId = req.params.id;
      var note = req.body.note;
        var productVariant = await ProductVariants.findOne({_id:productVariantId});
        if(productVariant){
          await ProductVariants.updateOne(
            {_id:productVariantId},
            {
              $set:{
                inventoryNote: note
              }
            }
          );
          return res.json({
            messagge: "Updated Successfully",
            variant: "success",
          }); 
        }
        return res.json({
          messagge: "Error: Sorry, no product found",
          variant: "error",
        })
    }
    catch(error){
        res.json({
            messagge: "Error: " + error,
            variant: "error",
          })
    }
    
  }
  // Product-level inventory: all SKUs, variant rows, and transactions
  exports.getByProduct = async (req, res) => {
    try {
      const productId = req.params.product_id;
      const product = await Products.findById(productId).populate(
        PRODUCT_INVENTORY_POPULATE,
      );
      if (!product) {
        return res.status(404).json({
          messagge: "Product not found",
          variant: "error",
        });
      }
      await repairLegacyMetalBaselines(productId);
      if (Array.isArray(product.productMetalComponents)) {
        const freshMetals = await ProductMetalComponents.find({
          product: productId,
        })
          .select("componentQty")
          .lean();
        const qtyById = new Map(
          freshMetals.map((m) => [String(m._id), Number(m.componentQty) || 0]),
        );
        for (const m of product.productMetalComponents) {
          const id = m?._id != null ? String(m._id) : "";
          if (id && qtyById.has(id)) {
            m.componentQty = qtyById.get(id);
          }
        }
      }
      const variants = await ProductVariants.find({ product: productId }).select(
        "productCode quantity",
      );
      const variantIds = variants.map((v) => v._id);
      const transactions = variantIds.length
        ? await ProductInventory.find({ variant: { $in: variantIds } })
            .sort({ createdAt: -1 })
            .populate("vendor")
            .populate({ path: "variant", select: "productCode quantity" })
        : [];
      res.json({
        product,
        variants,
        transactions,
      });
    } catch (error) {
      res.json({
        messagge: "Error: " + error,
        variant: "error",
      });
    }
  };

  exports.getProductIdForVariant = async (req, res) => {
    try {
      const v = await ProductVariants.findById(req.params.variant_id).select(
        "product productCode",
      );
      if (!v) {
        return res.status(404).json({
          messagge: "Variant not found",
          variant: "error",
        });
      }
      res.json({ productId: v.product, productCode: v.productCode });
    } catch (error) {
      res.json({
        messagge: "Error: " + error,
        variant: "error",
      });
    }
  };

  // Get All Transactions (single SKU)
  exports.getAllTransactions = async (req, res) => {
    try{
        var inventoryList = await ProductInventory.find({variant: req.params.variant_id})
          .sort({createdAt:-1})
          .populate("vendor")
          .populate({
            path: "variant",
            select: "productCode quantity product",
          });
        res.json(inventoryList);
    }
    catch(error){
        res.json({
            messagge: "Error: " + error,
            variant: "error",
          })
    }
    
  }

  //add inventory
  exports.addInventory = async (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/add"]) {
      try{
        const qty = parseInt(req.body.quantity, 10);
        if (!Number.isFinite(qty) || qty < 1) {
          return res.json({
            messagge: " Error: Invalid quantity",
            variant: "error",
          });
        }

        const bindingKey = (req.body.inventoryBindingKey || "").trim();
        const parsed = parseBindingKey(bindingKey);
        const productVariant = await ProductVariants.findOne({
          _id: req.params.variant_id,
        });
        if (!productVariant) {
          return res.json({
            messagge: "Error: Sorry, no product found",
            variant: "error",
          });
        }

        const useBindingLedger =
          isComponentBindingKey(bindingKey) ||
          parsed?.kind === "sku";

        await new ProductInventory({
            variant: req.params.variant_id,
            vendor: req.body.vendor,
            quantity: qty,
            date: req.body.date,
            description: req.body.description,
            purchasePrice: req.body.purchasePrice,
            invoiceNumber: req.body.invoiceNumber,
            inventoryBindingKey: bindingKey,
            inventoryBindingLabel: req.body.inventoryBindingLabel || "",
            transactionType: 'cr'
        }).save();

        if (!useBindingLedger) {
          await ProductVariants.updateOne(
            { _id: req.params.variant_id },
            { $inc: { quantity: qty } },
          );
        }

        const invCtx = await getInventoryActivityContext(req.params.variant_id, {
          bindingLabel: req.body.inventoryBindingLabel,
          bindingKey: bindingKey,
        });
        await logActivity({
          req,
          action: "product_inventory_added",
          entityType: "inventory",
          entityId: req.params.variant_id,
          description: inventoryAddedDescription(
            invCtx.productName,
            invCtx.variantName
          ),
          metadata: {
            productId: invCtx.productId,
            productName: invCtx.productName,
            variantName: invCtx.variantName,
            quantity: qty,
          },
        });

        res.json({
            messagge: title + " Added",
            variant: "success",
          })
      }
      catch(err){
        res.json({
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
    return
  }

  //remove inventory
  exports.removeInventory = async (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/add"]) {
        try{
          const qty = parseInt(req.body.quantity, 10);
          if (!Number.isFinite(qty) || qty < 1) {
            return res.json({
              messagge: " Error: Invalid quantity",
              variant: "error",
            });
          }

          const productVariant = await ProductVariants.findOne({
            _id: req.params.variant_id,
          });
          if (!productVariant) {
            return res.json({
              messagge: "Error: Sorry, no product found",
              variant: "error",
            });
          }

          const bindingKey = (req.body.inventoryBindingKey || "").trim();
          const parsed = parseBindingKey(bindingKey);
          const productId =
            productVariant.product?._id ?? productVariant.product;
          const useBindingLedger =
            isComponentBindingKey(bindingKey) || parsed?.kind === "sku";

          let available = 0;
          if (useBindingLedger) {
            available =
              (await getAvailableQtyForBinding(productId, bindingKey)) ?? 0;
          } else {
            const legacyTxs = await ProductInventory.find({
              variant: productVariant._id,
            }).lean();
            const legacyNet = netInventoryByBindingKey(legacyTxs)[""] || 0;
            available = Math.max(
              0,
              (Number(productVariant.quantity) || 0) + legacyNet,
            );
          }

          if (available < qty) {
            const label =
              (req.body.inventoryBindingLabel || "").trim() || "this variant";
            return res.json({
              messagge:
                available > 0
                  ? ` Error: You can remove maximum of ${available} quantity for ${label}`
                  : ` Error: No stock available to remove for ${label}. Add inventory first or check the inventory page total.`,
              variant: "error",
            });
          }

          await new ProductInventory({
              variant: req.params.variant_id,
              quantity: qty,
              date: req.body.date,
              description: req.body.description,
              inventoryBindingKey: bindingKey,
              inventoryBindingLabel: req.body.inventoryBindingLabel || "",
              transactionType: 'dr'
          }).save();

          if (!useBindingLedger) {
            await ProductVariants.updateOne(
              { _id: req.params.variant_id },
              { $inc: { quantity: qty * -1 } },
            );
          }

          const invCtx = await getInventoryActivityContext(req.params.variant_id, {
            bindingLabel: req.body.inventoryBindingLabel,
            bindingKey: bindingKey,
          });
          await logActivity({
            req,
            action: "product_inventory_removed",
            entityType: "inventory",
            entityId: req.params.variant_id,
            description: inventoryRemovedDescription(
              invCtx.productName,
              invCtx.variantName
            ),
            metadata: {
              productId: invCtx.productId,
              productName: invCtx.productName,
              variantName: invCtx.variantName,
              quantity: qty,
            },
          });

          res.json({
            messagge: title + " Removed",
            variant: "success",
          })
        }
        catch(err){
        res.json({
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
    return
    }

export default exports;