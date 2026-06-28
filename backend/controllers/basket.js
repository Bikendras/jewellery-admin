import express from "express";
import passport from "passport";

import Basket from "../models/basket.model.js";
import Customers from "../models/customer.model.js";
import Coupons from "../models/coupons.model.js";
import Products from "../models/products.model.js";
import ProductVariants from "../models/productVariants.model.js";
import iThinkLogisticsController from "./iThinkLogistics.js";
import productPrice from "../utils/productPrice.js";
import {
  buildBasket as buildBasketUtil,
  basketLineToBuildInput,
  resolveLineFinishLabel,
} from "../utils/basketBuilder.js";
import { resolveInventoryBindingLabel } from "../utils/metalComponentStock.js";
import { resolveImageForBinding } from "../utils/orderLineImage.js";
import { getAvailableQtyForBinding } from "../utils/metalComponentStock.js";
import { resolveGiftWrap } from "../constants/giftWrapOptions.js";

function giftWrapBuildInput(incoming = {}, oldBasket = null) {
  return {
    giftWrapType:
      incoming.giftWrapType !== undefined
        ? incoming.giftWrapType
        : oldBasket?.giftWrapType,
    giftWrap:
      incoming.giftWrap !== undefined ? incoming.giftWrap : oldBasket?.giftWrap,
  };
}

const { getPriceDetails } = productPrice;
const IthinkLogistics = iThinkLogisticsController;

const router = express.Router();
const exports = {};
const title = "Basket";
const roleTitle = "basket";

// get all items
// SECURITY: this is exposed under user-jwt at `GET /basket`, so it MUST scope
// the query to the requesting customer; otherwise any logged-in user could
// read every other user's basket.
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
      Basket.find({ customer_id: customerId })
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
exports.add = (req, res) => {
    const rolesControl = req.user.isActive;
    if (rolesControl) {
      new Basket(req.body)
        .save()
        .then(() =>
          res.json({
            messagge: title + " Added",
            variant: "success",
          })
        )
        .catch((err) =>
          res.json({
            messagge: " Error: " + err,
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

// all basket items
/* exports.allproducts = (req, res) => {
  Products.find(req.body)
    .then((data) => {
      res.json(data);
    })
    .catch((err) =>
      res.json({
        messagge: "Error: " + err,
        variant: "error",
      })
    );
} */

exports.allproducts = async (req, res) => {
  try{
    const variantIds = Array.isArray(req.body?.variantIds) ? req.body.variantIds : [];
    const lineRows = Array.isArray(req.body?.lines) ? req.body.lines : [];

    const idsFromLines = lineRows
      .map((line) => (line?.selectedVariant != null ? String(line.selectedVariant) : ""))
      .filter(Boolean);
    const uniqueVariantIds = [
      ...new Set([
        ...variantIds.map((id) => String(id)).filter(Boolean),
        ...idsFromLines,
      ]),
    ];

    if (uniqueVariantIds.length === 0) {
      return res.json([]);
    }

    var result = await ProductVariants.find({ _id: { $in: uniqueVariantIds } })
      .populate("product")
      .populate("productImages");

    const variantById = new Map();
    for (const variant of result) {
      variantById.set(String(variant._id), variant);
    }

    const linesToBuild =
      lineRows.length > 0
        ? lineRows
        : uniqueVariantIds.map((selectedVariant) => ({ selectedVariant }));

    const productDetails = [];
    for (const line of linesToBuild) {
      const variantId =
        line?.selectedVariant != null ? String(line.selectedVariant) : "";
      if (!variantId) continue;
      const variant = variantById.get(variantId);
      if (!variant) continue;

      const bindingKey =
        line?.inventoryBindingKey != null ? String(line.inventoryBindingKey).trim() : "";

      const row = JSON.parse(JSON.stringify(variant));
      var { priceDetails, offerDetails } = await getPriceDetails(variant);
      row.priceDetails = priceDetails;
      row.offerDetails = offerDetails;

      let availableQuantity = Number(variant?.quantity) || 0;
      const productId = variant?.product?._id;
      if (bindingKey && productId) {
        const boundAvail = await getAvailableQtyForBinding(productId, bindingKey);
        if (boundAvail != null) availableQuantity = boundAvail;
        row.inventoryBindingKey = bindingKey;
      }
      row.availableQuantity = Math.max(0, Math.floor(availableQuantity));
      const finishLabel = await resolveLineFinishLabel(variant, bindingKey);
      if (finishLabel) row.finishLabel = finishLabel;
      if (bindingKey && productId) {
        const lineImg = await resolveImageForBinding(productId, bindingKey);
        if (lineImg) row.lineImage = lineImg;
      }
      productDetails.push(row);
    }

    return res.json(productDetails);
  }
  catch(err){
    return res.json({
      messagge: "Error: " + err,
      variant: "error",
    })
  }
  
    
}

export default exports;
// fetch data by id
exports.getId = (req, res) => {
    const rolesControl = req.user.isActive;
    if (rolesControl) {
      Basket.findById(req.params.id)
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
// SECURITY: ignore the customer id in the URL and always read the basket of
// the JWT-authenticated user. Otherwise a logged-in customer could fetch any
// other customer's basket simply by guessing their _id.
exports.getCustomerId = async (req, res) => {
    const rolesControl = req.user.isActive;

    if (rolesControl) {
      const customerId = req.user._id;
      if (!customerId) {
        return res.status(401).json({
          messagge: "Unauthorized",
          variant: "error",
        });
      }
      try {
        const data = await Basket.findOne({ customer_id: customerId }).lean();
        if (data?.products?.length) {
          const variantIds = data.products
            .map((p) => (p?.selectedVariant != null ? String(p.selectedVariant) : ""))
            .filter(Boolean);
          const variants =
            variantIds.length > 0
              ? await ProductVariants.find({ _id: { $in: variantIds } }).lean()
              : [];
          const variantById = new Map(variants.map((v) => [String(v._id), v]));

          for (const line of data.products) {
            const binding =
              line?.inventoryBindingKey != null ? String(line.inventoryBindingKey).trim() : "";
            const productId = line?.product_id != null ? String(line.product_id) : "";

            if (binding && productId) {
              const boundImg = await resolveImageForBinding(productId, binding);
              if (boundImg) line.img = boundImg;
            }

            if (line?.finishLabel != null && String(line.finishLabel).trim()) continue;

            if (binding) {
              const label = await resolveInventoryBindingLabel(binding);
              if (label) line.finishLabel = label;
              continue;
            }
            const variant = variantById.get(String(line?.selectedVariant ?? ""));
            if (variant) {
              const label = await resolveLineFinishLabel(variant, "");
              if (label) line.finishLabel = label;
            }
          }
        }
        return res.json(data);
      } catch (err) {
        return res.status(400).json({
          messagge: "Error: " + err,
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

// update data by customer id
exports.addCustomerId = async (req, res) => {
    const rolesControl = req.user.isActive;

    if (rolesControl) {
      try{
        var oldBasket = await Basket.findOne({ customer_id: req.user });
        var newBasket = req.body;
        const lineBindingKey = (p) =>
          p?.inventoryBindingKey != null ? String(p.inventoryBindingKey).trim() : "";
        const sameBasketLine = (a, b) =>
          String(a?.selectedVariant) === String(b?.selectedVariant) &&
          lineBindingKey(a) === lineBindingKey(b);

        var updatedProducts = oldBasket ? [...oldBasket.products] : [];
        newBasket.products.forEach((newProduct)=>{
          var findIndex = updatedProducts.findIndex((product)=> sameBasketLine(product, newProduct));
          if(findIndex==-1) {
            updatedProducts.push(newProduct);
          } else {
            updatedProducts[findIndex].qty =
              Number(updatedProducts[findIndex].qty || 0) + Number(newProduct.qty || 0);
            const binding = lineBindingKey(newProduct);
            if (binding) updatedProducts[findIndex].inventoryBindingKey = binding;
          }
        })

        const buildResult = await buildBasketUtil(
          {
            products: updatedProducts.map((p) => basketLineToBuildInput(p)),
            shipping_address: oldBasket?.shipping_address || {},
            billing_address: oldBasket?.billing_address || {},
            shipToDiffAddress: oldBasket?.shipToDiffAddress || false,
            useWalletCredits: oldBasket?.useWalletCredits || false,
            couponCode: oldBasket?.couponCode || null,
            ...giftWrapBuildInput({}, oldBasket),
            note: oldBasket?.note || "",
            paymentType: oldBasket?.paymentType || "gateway",
          },
          req.user,
          { persist: true },
        );
        if (!buildResult.success) {
          return res.status(400).json({
            success: false,
            message: buildResult.error || "Could not add to cart",
            stockError: buildResult.stockError === true,
          });
        }
        return res.json({
          success: true,
          data: buildResult.basket,
        })
      }
      catch(error){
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

  exports.updateCustomerCart = async (req, res) => {
    const rolesControl = req.user.isActive;

    if (rolesControl) {
      try{
        const oldBasket = await Basket.findOne({ customer_id: req.user }).lean();
        const incoming = req.body || {};
        const productRows = Array.isArray(incoming.products) ? incoming.products : null;

        if (productRows) {
          const buildResult = await buildBasketUtil(
            {
              products: productRows.map((p) => basketLineToBuildInput(p)),
              shipping_address:
                incoming.shipping_address ?? oldBasket?.shipping_address ?? {},
              billing_address:
                incoming.billing_address ?? oldBasket?.billing_address ?? {},
              shipToDiffAddress:
                incoming.shipToDiffAddress ?? oldBasket?.shipToDiffAddress ?? false,
              useWalletCredits:
                incoming.useWalletCredits ?? oldBasket?.useWalletCredits ?? false,
              couponCode:
                incoming.couponCode !== undefined
                  ? incoming.couponCode
                  : oldBasket?.couponCode ?? null,
              ...giftWrapBuildInput(incoming, oldBasket),
              note:
                incoming.note !== undefined ? incoming.note : oldBasket?.note || "",
              paymentType:
                incoming.paymentType ?? oldBasket?.paymentType ?? "gateway",
            },
            req.user,
            { persist: true },
          );
          if (!buildResult.success) {
            return res.status(400).json({
              success: false,
              message: buildResult.error || "Could not update cart",
              stockError: buildResult.stockError === true,
            });
          }
          return res.json({
            success: true,
            result: buildResult.basket,
          });
        }

        const patch = { ...incoming };
        const giftWrapTouched =
          patch.giftWrapType !== undefined || patch.giftWrap !== undefined;
        if (giftWrapTouched) {
          Object.assign(patch, resolveGiftWrap(giftWrapBuildInput(patch, oldBasket)));
        }

        if (giftWrapTouched && Array.isArray(oldBasket?.products) && oldBasket.products.length > 0) {
          const buildResult = await buildBasketUtil(
            {
              products: oldBasket.products.map((p) => basketLineToBuildInput(p)),
              shipping_address: oldBasket?.shipping_address ?? {},
              billing_address: oldBasket?.billing_address ?? {},
              shipToDiffAddress: oldBasket?.shipToDiffAddress ?? false,
              useWalletCredits: oldBasket?.useWalletCredits ?? false,
              couponCode: oldBasket?.couponCode ?? null,
              giftWrap: patch.giftWrap,
              giftWrapType: patch.giftWrapType,
              note: oldBasket?.note || "",
              paymentType: oldBasket?.paymentType ?? "gateway",
            },
            req.user,
            { persist: true },
          );
          if (!buildResult.success) {
            return res.status(400).json({
              success: false,
              message: buildResult.error || "Could not update cart",
              stockError: buildResult.stockError === true,
            });
          }
          return res.json({
            success: true,
            result: buildResult.basket,
          });
        }

        await Basket.findOneAndUpdate(
          {
            customer_id: req.user
          },
          {$set: patch},
          {
            upsert:true,
            new: true
          }
        )
        return res.json({
          success: true
        })
      }
      catch(error){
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
exports.deleteId = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "delete"]) {
      Basket.findByIdAndDelete(req.params.id)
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
    } else {
      res.status(403).json({
        message: {
          messagge: "Your account not active!",
          variant: "error",
        },
      });
    }
  }

// update data by id
exports.update = (req, res) => {
    const rolesControl = req.user.isActive;

    if (rolesControl) {
      Basket.findByIdAndUpdate(req.params.id, req.body)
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

  exports.previewLines = async (req, res) => {
    const rolesControl = req.user?.isActive;
    if (!rolesControl) {
      return res.status(403).json({
        success: false,
        message: "Your account is not active",
      });
    }
    try {
      const products = Array.isArray(req.body?.products) ? req.body.products : [];
      if (!products.length) {
        return res.status(400).json({
          success: false,
          message: "No items to checkout",
        });
      }
      const existingBasket = await Basket.findOne({ customer_id: req.user._id }).lean();
      const build = await buildBasketUtil(
        {
          products: products.map((p) => basketLineToBuildInput(p)),
          shipping_address: existingBasket?.shipping_address || {},
          billing_address: existingBasket?.billing_address || {},
          shipToDiffAddress: existingBasket?.shipToDiffAddress || false,
          useWalletCredits: existingBasket?.useWalletCredits || false,
          couponCode: null,
          giftWrapType: existingBasket?.giftWrapType,
          giftWrap: existingBasket?.giftWrap === true,
          note: existingBasket?.note || "",
          paymentType: existingBasket?.paymentType || "gateway",
        },
        req.user,
        { persist: false },
      );
      if (!build.success) {
        return res.status(400).json({
          success: false,
          message: build.error || "Could not validate items",
          stockError: build.stockError === true,
        });
      }
      const basket = build.basket || {};
      const priceWithoutGst = Number(basket.priceWithoutGst ?? basket.price ?? 0) || 0;
      const gst = Number(basket.gst ?? 0) || 0;
      const finalPrice = Number(basket.finalPrice ?? priceWithoutGst + gst) || 0;
      return res.json({
        success: true,
        pricing: {
          subtotalExclTax: Math.round(priceWithoutGst),
          taxTotal: Math.round(gst),
          totalInclTax: Math.round(finalPrice),
        },
      });
    } catch (error) {
      return res.status(500).json({
        success: false,
        message: "Please try again after some time",
      });
    }
  };

  exports.buildBasket = async (req, res) => {
    const user = req.user || null;
    var fetchBasketDetails = await buildBasketUtil(req.body, user, { persist: true });
    if(fetchBasketDetails.success){
      return res.json({
        variant: "success",
        result: fetchBasketDetails.basket
      });
    }
    return res.json({
      messagge: "Error: " + fetchBasketDetails.error,
      variant: "error",
    })
  }

  exports.mergeBasket = async (req, res) => {
    var {
      products
    } = req.body;
    const productRows = Array.isArray(products) ? products : [];
    const rootPaymentType = req.body?.paymentType;
    const user = req.user || null;
    let fetchBasketDetails;
    //get user basket products
    var userBasket = await Basket.findOne({ customer_id: req.user._id });
    if(!userBasket){
      fetchBasketDetails = await buildBasketUtil(req.body, user, { persist: true });
    }
    else{
      var mergedData = { ...req.body };
      //merge products
      const lineBindingKey = (p) =>
        p?.inventoryBindingKey != null ? String(p.inventoryBindingKey).trim() : "";
      const sameBasketLine = (a, b) =>
        String(a.selectedVariant) === String(b.selectedVariant) &&
        lineBindingKey(a) === lineBindingKey(b);

      var mergedProducts = productRows.map((product)=>{
        const linePt =
          product.paymentType != null && String(product.paymentType).trim() !== ""
            ? String(product.paymentType).trim()
            : rootPaymentType != null && String(rootPaymentType).trim() !== ""
              ? String(rootPaymentType).trim()
              : undefined;
        const row = {
          product_id: product.product_id,
          selectedVariant: product.selectedVariant,
          qty: product.qty,
        };
        if (linePt) row.paymentType = linePt;
        const binding = lineBindingKey(product);
        if (binding) row.inventoryBindingKey = binding;
        return row;
      });
      var userBasketProduct = userBasket.products;
      for(const product of userBasketProduct){
        var defaultProductIndex = mergedProducts.findIndex((defaultProduct)=>
          sameBasketLine(defaultProduct, product),
        );
        if(defaultProductIndex!=-1){
          mergedProducts[defaultProductIndex].qty = Math.max(mergedProducts[defaultProductIndex].qty, product.qty);
          if (product.paymentType != null && String(product.paymentType).trim() !== "") {
            mergedProducts[defaultProductIndex].paymentType = String(product.paymentType).trim();
          } else if (rootPaymentType != null && String(rootPaymentType).trim() !== "") {
            mergedProducts[defaultProductIndex].paymentType = String(rootPaymentType).trim();
          }
          const binding = lineBindingKey(product);
          if (binding) mergedProducts[defaultProductIndex].inventoryBindingKey = binding;
        }
        else{
          const existingLinePt =
            product.paymentType != null && String(product.paymentType).trim() !== ""
              ? String(product.paymentType).trim()
              : userBasket.paymentType != null && String(userBasket.paymentType).trim() !== ""
                ? String(userBasket.paymentType).trim()
                : "gateway";
          const row = {
            product_id: product.product_id,
            selectedVariant: product.selectedVariant,
            qty: product.qty,
            paymentType: existingLinePt,
          };
          const binding = lineBindingKey(product);
          if (binding) row.inventoryBindingKey = binding;
          mergedProducts.push(row);
        }
      }
      mergedData.products = mergedProducts
      // Top-level paymentType: keep cart default when cart already had lines (per-line paymentType handles mixed cart)
      const hadExistingLines = Array.isArray(userBasketProduct) && userBasketProduct.length > 0;
      mergedData.paymentType = hadExistingLines
        ? (userBasket.paymentType || "gateway")
        : (rootPaymentType != null && String(rootPaymentType).trim() !== ""
            ? String(rootPaymentType).trim()
            : userBasket.paymentType || "gateway");
      //merge coupon code
      if(!mergedData.couponCode){
        if(userBasket.couponCode)
          mergedData.couponCode = userBasket.couponCode;
      }
      //merge shipping and billing address
      /* if(mergedData.shipToDiffAddress!=true){
        if(userBasket.couponCode)
          mergedData.couponCode = userBasket.couponCode;
      } */
      fetchBasketDetails = await buildBasketUtil(mergedData, user, { persist: true });
    }
    if(fetchBasketDetails.success){
      return res.json({
        variant: "success",
        result: fetchBasketDetails.basket
      });
    }
    return res.json({
      messagge: "Error: " + fetchBasketDetails.error,
      variant: "error",
    })
  }
  exports.buildBasketOld = async (req, res) => {
    try{
      var totalListedPrice = 0;
      var totalPrice = 0;
      var inputProductVariants = req.body.products.map((product)=>product.selectedVariant);
      var result = await ProductVariants.find({_id:{$in:inputProductVariants}})
                                  .populate("product")
                                  .populate("productImages")
  
      var productDetails = JSON.parse(JSON.stringify(result));
      if(productDetails && productDetails.length>0){
        var variants = result;
        for(const [key, variant] of Object.entries(variants)){
          var {priceDetails, offerDetails} = await getPriceDetails(variant);
          productDetails[key].priceDetails = priceDetails;
          productDetails[key].offerDetails = offerDetails;
          totalListedPrice+=priceDetails.price;
          //basketDetails.listedPriceWithGst+=priceDetails.priceWithGst;
          totalPrice+=priceDetails.finalPrice;
          /* basketDetails.gst+=priceDetails.gstAmount;
          basketDetails.finalPrice+=priceDetails.grandTotal; */
        }
      }
      // check coupon
      var totalCouponDiscount = 0;
      var couponCode = "Flat2500";
      var couponDetails = await Coupons.findOne({couponCode:couponCode});
      if(couponDetail){
        var canCouponBeApplied = false;
        if(couponDetails.minCartValue ){

        }
      }
      var basketDetails = {
        products:productDetails.map((productVariant)=>{
                    return {
                      product_id: productVariant.product._id,
                      selectedVariant: productVariant._id,
                      
                    }
                  }),
        listedPrice:totalListedPrice,
        listedPriceWithGst:totalListedPrice*1.03,
        price:totalPrice,
        couponDiscount:0,
        shippingCharge:0,
        priceWithoutGst:0,
        gst:0,
        finalPrice:0
      }
      return res.json(basketDetails);
    }
    catch(err){
      return res.json({
        messagge: "Error: " + err,
        variant: "error",
      })
    }
    
      
  }

