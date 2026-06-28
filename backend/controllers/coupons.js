import express from "express";
import passport from "passport";
import moment from "moment";

import Coupons from "../models/coupons.model.js";
import Basket from "../models/basket.model.js";
import {
  buildBasket as buildBasketUtil,
  basketLineToBuildInput,
} from "../utils/basketBuilder.js";

function buildErrorMessage(err, fallback = "Could not rebuild basket") {
  if (typeof err === "string" && err.trim()) return err.trim();
  if (err && typeof err === "object" && typeof err.message === "string" && err.message.trim()) {
    return err.message.trim();
  }
  return fallback;
}

const router = express.Router();
const exports = {};
const title = "Products";
const roleTitle = "products";


//get user available codes
exports.getAvailableCodes = async (req,res)=>{
  try{
    const userId = req.isAuthenticated()? req.user._id:null
    var query = {
      "couponValidity.0":{$lte:moment().toDate()},
      "couponValidity.1":{$gte:moment().toDate()},
      $or:[
        {couponType: {$ne:"user"}}
      ]
    }
    if(userId){
      query["$or"].push({
        applicableOnUsers:{$eq:userId}
      });
    }
    var couponList = await Coupons.find(query);
    return res.json({
      variant: "success",
      result: couponList
    })
  }
  catch(error){
    return res.json({
      messagge: "Error: " + error,
      variant: "error",
    })
  }
}

//check if CouponApplicable
exports.isCouponApplicable = async (req,res)=>{
  try{
    const {
      basket,
      couponCode
    } = req.body;
    const userId = req.isAuthenticated()? req.user._id:null
    var applyCouponResponse = await Coupons.applyCoupon(basket, couponCode, userId);
    if(applyCouponResponse.success){
      return res.json({
        variant: "success"
      })
    }
    else{
      return res.json({
        variant: "error",
        messagge: applyCouponResponse.message,
      })
    }
    
  }
  catch(error){
    return res.json({
      messagge: "Error: " + error,
      variant: "error",
    })
  }
}

/**
 * POST /coupons/apply  (user-jwt)
 * body: { couponCode }
 * Validates the coupon for the current user's basket, persists the coupon
 * on the basket and returns the updated basket totals.
 *
 * NOTE: Applying a coupon here does NOT mark it as used. The redemption is
 * only recorded after a successful order is placed/paid.
 */
exports.applyToBasket = async (req, res) => {
  try {
    const user = req.user;
    if (!user || !user._id) {
      return res.status(401).json({ success: false, message: "Please login to apply a coupon" });
    }
    const couponCode = String(req.body?.couponCode || "").trim();
    if (!couponCode) {
      return res.status(400).json({ success: false, message: "Please enter a coupon code" });
    }

    const buyNow = req.body?.buyNow === true;
    const requestProducts = Array.isArray(req.body?.products) ? req.body.products : [];

    let userBasket = await Basket.findOne({ customer_id: user._id }).lean();
    const basketEmpty =
      !userBasket ||
      !Array.isArray(userBasket.products) ||
      userBasket.products.length === 0;

    let linesForBuild;
    if (requestProducts.length > 0) {
      linesForBuild = requestProducts.map((p) => basketLineToBuildInput(p));
    } else if (!basketEmpty) {
      linesForBuild = (userBasket.products || []).map((p) => basketLineToBuildInput(p));
    } else {
      return res.status(400).json({
        success: false,
        message: "Your cart is empty. Add items before applying a coupon.",
      });
    }

    // Legacy: seed an empty basket only when not buy-now (never replace cart for buy-now).
    if (basketEmpty && requestProducts.length > 0 && !buyNow) {
      const seedBuild = await buildBasketUtil(
        {
          products: linesForBuild,
          shipping_address: userBasket?.shipping_address || {},
          billing_address: userBasket?.billing_address || {},
          shipToDiffAddress: userBasket?.shipToDiffAddress || false,
          useWalletCredits: userBasket?.useWalletCredits || false,
          couponCode: null,
          giftWrapType: userBasket?.giftWrapType,
          giftWrap: userBasket?.giftWrap === true,
          note: userBasket?.note || "",
          paymentType: userBasket?.paymentType || "gateway",
        },
        user,
        { persist: true },
      );
      if (!seedBuild.success) {
        const status = seedBuild.stockError === true ? 400 : 500;
        return res.status(status).json({
          success: false,
          message: buildErrorMessage(seedBuild.error),
          stockError: seedBuild.stockError === true,
        });
      }
      userBasket = seedBuild.basket;
    }

    const basketMeta = userBasket || {};

    // Virtual build for coupon validation — cart product lines are not replaced.
    const build = await buildBasketUtil(
      {
        products: linesForBuild,
        shipping_address: basketMeta.shipping_address || {},
        billing_address: basketMeta.billing_address || {},
        shipToDiffAddress: basketMeta.shipToDiffAddress || false,
        useWalletCredits: basketMeta.useWalletCredits || false,
        couponCode,
        giftWrapType: basketMeta.giftWrapType,
        giftWrap: basketMeta.giftWrap === true,
        note: basketMeta.note || "",
        paymentType: basketMeta.paymentType || "gateway",
      },
      user,
      { persist: false }
    );
    if (!build.success) {
      const status = build.stockError === true ? 400 : 500;
      return res.status(status).json({
        success: false,
        message: buildErrorMessage(build.error),
        stockError: build.stockError === true,
      });
    }

    // The buildBasket helper silently skips invalid coupons. Run an explicit
    // check here so we can return a precise error to the user.
    const merchandiseTotal = (build.basket.products || []).reduce(
      (sum, p) =>
        sum + (Number(p.offerPrice ?? p.total ?? 0) || 0) * (Number(p.qty) || 1),
      0,
    );
    const probeBasket = {
      products: build.basket.products,
      finalPrice: merchandiseTotal,
    };
    const validation = await Coupons.applyCoupon(
      probeBasket,
      couponCode,
      user._id,
      false
    );
    if (!validation.success) {
      return res.json({ success: false, message: validation.message });
    }

    // Persist the coupon on the saved basket so subsequent /placeOrder picks it up.
    await Basket.findOneAndUpdate(
      { customer_id: user._id },
      {
        $set: {
          couponCode: build.basket.couponCode,
          couponId: validation.coupon?._id,
          couponDiscount: build.basket.couponDiscount,
          finalPrice: build.basket.finalPrice,
          payableAmount: build.basket.payableAmount,
        },
      },
      { upsert: true, new: true }
    );

    return res.json({
      success: true,
      message: "Coupon applied",
      result: {
        couponCode: build.basket.couponCode,
        couponId: validation.coupon?._id,
        couponName: validation.coupon?.couponName,
        offerType: validation.coupon?.offerType,
        offerValue: validation.coupon?.offerValue,
        couponDiscount: build.basket.couponDiscount,
        finalPrice: build.basket.finalPrice,
        payableAmount: build.basket.payableAmount,
      },
    });
  } catch (error) {
    console.log("apply coupon failed:", error?.message || error);
    return res.status(500).json({ success: false, message: "Could not apply coupon" });
  }
};

/**
 * POST /coupons/remove  (user-jwt)
 * Removes any coupon currently applied to the user's basket.
 */
exports.removeFromBasket = async (req, res) => {
  try {
    const user = req.user;
    if (!user || !user._id) {
      return res.status(401).json({ success: false, message: "Please login first" });
    }
    const userBasket = await Basket.findOne({ customer_id: user._id }).lean();
    if (!userBasket) {
      return res.json({ success: true, message: "No coupon applied" });
    }

    const build = await buildBasketUtil(
      {
        products: (userBasket.products || []).map((p) => basketLineToBuildInput(p)),
        shipping_address: userBasket.shipping_address || {},
        billing_address: userBasket.billing_address || {},
        shipToDiffAddress: userBasket.shipToDiffAddress || false,
        useWalletCredits: userBasket.useWalletCredits || false,
        couponCode: null,
        giftWrapType: userBasket.giftWrapType,
        giftWrap: userBasket.giftWrap === true,
        note: userBasket.note || "",
        paymentType: userBasket.paymentType || "gateway",
      },
      user,
      { persist: false }
    );

    await Basket.findOneAndUpdate(
      { customer_id: user._id },
      {
        $set: {
          couponCode: null,
          couponDiscount: 0,
          finalPrice: build?.basket?.finalPrice ?? userBasket.price,
          payableAmount: build?.basket?.payableAmount ?? userBasket.price,
        },
        $unset: { couponId: 1 },
      },
      { upsert: true, new: true }
    );

    return res.json({ success: true, message: "Coupon removed" });
  } catch (error) {
    console.log("remove coupon failed:", error?.message || error);
    return res.status(500).json({ success: false, message: "Could not remove coupon" });
  }
};

// get all items
exports.getAll = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/list"]) {
      Coupons.find().sort({createdAt:-1})
        .then((data) => {
          res.json(data);
        })
        .catch((err) =>
          res.json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else if (rolesControl[roleTitle + "onlyyou"]) {
      Coupons.find({
        "created_user.id": `${req.user._id}`,
      })
      .sort({createdAt:-1})
        .then((data) => {
          res.json(data);
        })
        .catch((err) =>
          res.json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else if (req.user._id) {
      Coupons.find({
        customer_id: `${req.user._id}`,
      })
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
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

async function normalizeCouponPayload(body) {
  const couponDetails = { ...body };
  if (couponDetails.couponType === "product") {
    const fromProducts = Array.isArray(couponDetails.products)
      ? couponDetails.products
          .map((p) => p?.variant || p?._id || p?.key)
          .filter(Boolean)
      : [];
    const fromField = Array.isArray(couponDetails.applicableOnProducts)
      ? couponDetails.applicableOnProducts
      : [];
    couponDetails.applicableOnProducts =
      fromProducts.length > 0 ? fromProducts : fromField;
    if (couponDetails.applicableOnProducts.length === 0) {
      throw new Error("Select at least one product for this coupon");
    }
    couponDetails.applicableOnParentProducts = await Coupons.resolveParentProductIds(
      couponDetails.applicableOnProducts,
    );
  } else {
    couponDetails.applicableOnProducts = [];
    couponDetails.applicableOnParentProducts = [];
  }
  delete couponDetails.products;
  return couponDetails;
}

  exports.addEdit = async (req,res) =>{
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/add"]) {
      try{
        const couponDetails = await normalizeCouponPayload(req.body);
        if(couponDetails._id){
          await Coupons.findByIdAndUpdate(couponDetails._id, couponDetails);
        }
        else{
          await new Coupons(couponDetails).save();
        }
        return res.json({
          messagge: title + " Added",
          master: "success",
        })
      }
      catch(error){
        return res.json({
            messagge: " Error: " + error,
            master: "error",
          })
      }
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          master: "error",
        },
      });
    }
  }

// fetch data by id
exports.counts = (req, res) => {
    Coupons.countDocuments()
      .then((data) => res.json(data))
      .catch((err) =>
        res.status(400).json({
          messagge: "Error: " + err,
          variant: "error",
        })
      );
  }

// fetch data by id
exports.getById = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/list"]) {
      Coupons.findById(req.params.id)
        .then((data) => res.json(data))
        .catch((err) =>
          res.status(400).json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else if (rolesControl[roleTitle + "onlyyou"]) {
      Coupons.findOne({
        _id: req.params.id,
        "created_user.id": `${req.user._id}`,
      })
        .then((data) => {
          if (data) {
            res.json(data);
          } else {
            res.status(403).json({
              message: {
                messagge: "You are not authorized, go away!",
                variant: "error",
              },
            });
          }
        })
        .catch((err) =>
          res.status(400).json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else {
      res.status(403).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

// fetch data by id
exports.getStatus = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/list"]) {
      Coupons.find({ orderstatus_id: req.params.id })
        .then((data) => res.json(data))
        .catch((err) =>
          res.status(400).json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else if (rolesControl[roleTitle + "onlyyou"]) {
      Coupons.find({
        orderstatus_id: req.params.id,
        "created_user.id": `${req.user._id}`,
      })
        .then((data) => res.json(data))
        .catch((err) =>
          res.status(400).json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else if (req.user._id) {
      Coupons.find({
        orderstatus_id: req.params.id,
        customer_id: `${req.user._id}`,
      })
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
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

  exports.deleteById = async (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "delete"]) {
      try{
        await Coupons.findByIdAndDelete(req.params.id);
        res.json({
          messagge: title + " Deleted",
          variant: "info",
        })
      }
      catch(err){
        res.json({
          messagge: "Error: " + err,
          variant: "error",
        })
      }
    } else if (rolesControl[roleTitle + "onlyyou"]) {
      try{
        var resdata = await Coupons.deleteOne({
          _id: req.params.id,
          "created_user.id": `${req.user._id}`,
        });
        if(resdata.deletedCount > 0){
          res.json({
            messagge: title + " Deleted",
            variant: "info",
          })
        }
        else {
          res.status(403).json({
            message: {
              messagge: "You are not authorized, go away!",
              variant: "error",
            },
          });
        }
      }
      catch(err){
        res.json({
          messagge: "Error: " + err,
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
  }

// update data by id
exports.update = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/id"]) {
      Coupons.findByIdAndUpdate(req.params.id, req.body)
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
    } else if (rolesControl[roleTitle + "onlyyou"]) {
      Coupons.findOneAndUpdate(
        {
          _id: req.params.id,
          "created_user.id": `${req.user._id}`,
        },
        req.body
      )
        .then((resdata) => {
          if (resdata) {
            res.json({
              messagge: title + " Update",
              variant: "success",
            });
          } else {
            res.json({
              messagge: " You are not authorized, go away!",
              variant: "error",
            });
          }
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
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

  exports.getUserOrderDetails =async (req, res) => {
    try{
      var user = req.user;
      var myCoupons = await Coupons.find({customer: user });
      return res.json(myCoupons)
    }
    catch(error){
      console.error(error);
      return res.status(400).json({
        message: {
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

  exports.checkCouponCodeAvailable = async (req, res) => {
    var couponCode = req.body.couponCode;
    var couponId = req.body.couponId;
    var query = {
      couponCode: couponCode
    }
    if(couponId)
      query._id= {$ne:couponId}
    var doesExists = await Coupons.findOne(query);
    if(doesExists)
      return res.json({success: false});
    return res.json({success: true});
  }

export default exports;

