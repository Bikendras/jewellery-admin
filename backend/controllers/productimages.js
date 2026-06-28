import express from "express";
import passport from "passport";

import Productimages from "../models/productimages.model.js";
import { logActivity } from "../utils/activityLogger.js";
import {
  getProductImageActivityContext,
  productImageAddedDescription,
  productImageUpdatedDescription,
  productImageDeletedDescription,
} from "../utils/productActivityLabels.js";

const router = express.Router();
const exports = {};

const title = "Product Images";
const roleTitle = "productimages";

// get all items
exports.getAll = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/list"]) {
      Productimages.find()
        .populate("product_id")
        .populate({
          path: "productVariant",
          select: "productCode",
          populate: {
            path: "variantCombination",
            select: "name value",
            populate: { path: "variant", select: "name" },
          },
        })
        .populate({ path: "metalComponent", populate: ["metalType", "metalPurity", "metalColor"] })
        .populate({ path: "stoneComponent", populate: ["stoneType", "stoneColor"] })
        .populate({
          path: "diamondComponent",
          populate: [{ path: "diamondVariants", populate: ["variantMaster", "variantValue"] }],
        })
        .sort({ order: 1 })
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
      Productimages.find({
        "created_user.id": `${req.user._id}`,
      })
        .populate("product_id")
        .populate({
          path: "productVariant",
          select: "productCode",
          populate: {
            path: "variantCombination",
            select: "name value",
            populate: { path: "variant", select: "name" },
          },
        })
        .populate({ path: "metalComponent", populate: ["metalType", "metalPurity", "metalColor"] })
        .populate({ path: "stoneComponent", populate: ["stoneType", "stoneColor"] })
        .populate({
          path: "diamondComponent",
          populate: [{ path: "diamondVariants", populate: ["variantMaster", "variantValue"] }],
        })
        .sort({ order: 1 })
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

// post new items
exports.add = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/add"]) {
      new Productimages(req.body)
        .save()
        .then(async (doc) => {
          const ctx = await getProductImageActivityContext(doc._id);
          await logActivity({
            req,
            action: "product_image_created",
            entityType: "product_image",
            entityId: doc._id,
            description: productImageAddedDescription(
              doc._id,
              ctx.productName,
              ctx.variantName
            ),
            metadata: {
              productId: ctx.productId,
              productName: ctx.productName,
              variantName: ctx.variantName,
            },
          });
          return res.json({
            messagge: title + " Added",
            variant: "success",
          });
        })
        .catch((err) =>
          res.json({
            messagge: " Error: " + err,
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

//group name statistic
exports.statistic = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/list"]) {
      Productimages.aggregate([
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
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/list"]) {
      Productimages.findById(req.params.id)
        .populate("product_id")
        .populate({
          path: "productVariant",
          select: "productCode variantCombination",
          populate: {
            path: "variantCombination",
            select: "name value",
            populate: { path: "variant", select: "name" },
          },
        })
        .populate({ path: "metalComponent", populate: ["metalType", "metalPurity", "metalColor"] })
        .populate({ path: "stoneComponent", populate: ["stoneType", "stoneColor"] })
        .populate({
          path: "diamondComponent",
          populate: [{ path: "diamondVariants", populate: ["variantMaster", "variantValue"] }],
        })
        .then((data) => res.json(data))
        .catch((err) =>
          res.status(400).json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else if (rolesControl[roleTitle + "onlyyou"]) {
      Productimages.findOne({
        _id: req.params.id,
        "created_user.id": `${req.user._id}`,
      })
        .populate("product_id")
        .populate({
          path: "productVariant",
          select: "productCode variantCombination",
          populate: {
            path: "variantCombination",
            select: "name value",
            populate: { path: "variant", select: "name" },
          },
        })
        .populate({ path: "metalComponent", populate: ["metalType", "metalPurity", "metalColor"] })
        .populate({ path: "stoneComponent", populate: ["stoneType", "stoneColor"] })
        .populate({
          path: "diamondComponent",
          populate: [{ path: "diamondVariants", populate: ["variantMaster", "variantValue"] }],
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

// delete data by id
exports.deleteById = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "delete"]) {
      Productimages.findById(req.params.id)
        .then(async (doc) => {
          if (!doc) {
            return res.json({
              messagge: "Not found",
              variant: "error",
            });
          }
          const imageId = req.params.id;
          const ctx = await getProductImageActivityContext(imageId);
          await Productimages.findByIdAndDelete(req.params.id);
          await logActivity({
            req,
            action: "product_image_deleted",
            entityType: "product_image",
            entityId: imageId,
            description: productImageDeletedDescription(
              imageId,
              ctx.productName,
              ctx.variantName
            ),
            metadata: {
              productId: ctx.productId,
              productName: ctx.productName,
              variantName: ctx.variantName,
            },
          });
          return res.json({
            messagge: title + " Deleted",
            variant: "info",
          });
        })
        .catch((err) =>
          res.json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else if (rolesControl[roleTitle + "onlyyou"]) {
      Productimages.findOne({
        _id: req.params.id,
        "created_user.id": `${req.user._id}`,
      })
        .then(async (doc) => {
          if (!doc) {
            return res.status(403).json({
              message: {
                messagge: "You are not authorized, go away!",
                variant: "error",
              },
            });
          }
          const imageId = req.params.id;
          const ctx = await getProductImageActivityContext(imageId);
          const resdata = await Productimages.deleteOne({
            _id: req.params.id,
            "created_user.id": `${req.user._id}`,
          });
          if (resdata.deletedCount > 0) {
            await logActivity({
              req,
              action: "product_image_deleted",
              entityType: "product_image",
              entityId: imageId,
              description: productImageDeletedDescription(
                imageId,
                ctx.productName,
                ctx.variantName
              ),
              metadata: {
                productId: ctx.productId,
                productName: ctx.productName,
                variantName: ctx.variantName,
              },
            });
            return res.json({
              messagge: title + " delete",
              variant: "success",
            });
          }
          return res.status(403).json({
            message: {
              messagge: "You are not authorized, go away!",
              variant: "error",
            },
          });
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

async function logProductImageUpdated(req, imageId) {
  const ctx = await getProductImageActivityContext(imageId);
  await logActivity({
    req,
    action: "product_image_updated",
    entityType: "product_image",
    entityId: imageId,
    description: productImageUpdatedDescription(
      imageId,
      ctx.productName,
      ctx.variantName
    ),
    metadata: {
      productId: ctx.productId,
      productName: ctx.productName,
      variantName: ctx.variantName,
    },
  });
}

// update data by id
exports.update = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/id"]) {
      const imageId = req.params.id;
      Productimages.findById(imageId)
        .then(async (existing) => {
          if (!existing) {
            return res.json({
              messagge: "Not found",
              variant: "error",
            });
          }
          await Productimages.findByIdAndUpdate(imageId, req.body);
          await logProductImageUpdated(req, imageId);
          return res.json({
            messagge: title + " Update",
            variant: "success",
          });
        })
        .catch((err) =>
          res.json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else if (rolesControl[roleTitle + "onlyyou"]) {
      const imageId = req.params.id;
      Productimages.findOne({
        _id: imageId,
        "created_user.id": `${req.user._id}`,
      })
        .then(async (existing) => {
          if (!existing) {
            return res.json({
              messagge: " You are not authorized, go away!",
              variant: "error",
            });
          }
          const resdata = await Productimages.findOneAndUpdate(
            {
              _id: imageId,
              "created_user.id": `${req.user._id}`,
            },
            req.body
          );
          if (resdata) {
            await logProductImageUpdated(req, imageId);
            return res.json({
              messagge: title + " Update",
              variant: "success",
            });
          }
          return res.json({
            messagge: " You are not authorized, go away!",
            variant: "error",
          });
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

export default exports;


