import express from "express";
import passport from "passport";

import Categories from "../models/categories.model.js";

const router = express.Router();
const exports = {};

const title = "Categories";
const roleTitle = "categories";

function isAdminOrManager(req) {
  const u = req?.user;
  if (!u) return false;
  const isAdmin = u.isCustomer === false && u.isStaff === false && u.isManager === false;
  return isAdmin || u.isManager === true;
}

// get all active (non-deleted) items
exports.getAll = (req, res) => {
    const rolesControl = req.user.role;
    const { q } = req.query;
    const baseFilter = { isDeleted: { $ne: true } };
    const searchFilter = q
      ? {
          $or: [
            { title: { $regex: q, $options: "i" } },
            { description: { $regex: q, $options: "i" } },
          ],
        }
      : {};
    const filter = { ...baseFilter, ...searchFilter };

    if (rolesControl[roleTitle + "/list"] || isAdminOrManager(req)) {
      Categories.find(filter)
        .sort({ order: 1 })
        .then((data) => res.json(data))
        .catch((err) =>
          res.json({ messagge: "Error: " + err, variant: "error" })
        );
    } else if (rolesControl[roleTitle + "onlyyou"]) {
      Categories.find({ "created_user.id": `${req.user._id}`, ...filter })
        .then((data) => res.json(data))
        .catch((err) =>
          res.json({ messagge: "Error: " + err, variant: "error" })
        );
    } else {
      res.status(403).json({
        message: { messagge: "You are not authorized, go away!", variant: "error" },
      });
    }
  }

// get soft-deleted items (trash)
exports.getDeleted = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/list"] || isAdminOrManager(req)) {
      Categories.find({ isDeleted: true })
        .sort({ deletedAt: -1 })
        .then((data) => res.json(data))
        .catch((err) =>
          res.json({ messagge: "Error: " + err, variant: "error" })
        );
    } else {
      res.status(403).json({
        message: { messagge: "You are not authorized, go away!", variant: "error" },
      });
    }
  }

exports.counts = (req, res) => {
    Categories.countDocuments({ isDeleted: { $ne: true } })
      .then((data) => res.json(data))
      .catch((err) =>
        res.status(400).json({
          messagge: "Error: " + err,
          variant: "error",
        })
      );
  }

// post new items
exports.add = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/add"] || isAdminOrManager(req)) {
      new Categories(req.body)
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
          messagge: "You are not authorized, go away!",
          variant: "error",
        },
      });
    }
  }

// fetch data by id
exports.getById = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/list"]) {
      Categories.findById(req.params.id)
        .then((data) => res.json(data))
        .catch((err) =>
          res.status(400).json({
            messagge: "Error: " + err,
            variant: "error",
          })
        );
    } else if (rolesControl[roleTitle + "onlyyou"]) {
      Categories.findOne({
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

// soft-delete by id (move to trash)
exports.deleteById = async (req, res) => {
    const rolesControl = req.user.role;
    const softDeletePayload = { $set: { isDeleted: true, deletedAt: new Date() } };

    if (rolesControl[roleTitle + "delete"] || isAdminOrManager(req)) {
      try {
        await Categories.findByIdAndUpdate(req.params.id, softDeletePayload);
        await Categories.updateMany(
          { categories_id: req.params.id, isDeleted: { $ne: true } },
          softDeletePayload
        );
        res.json({ messagge: title + " moved to trash", variant: "info" });
      } catch (err) {
        res.json({ messagge: "Error: " + err, variant: "error" });
      }
    } else if (rolesControl[roleTitle + "onlyyou"]) {
      try {
        const resdata = await Categories.updateOne(
          { _id: req.params.id, "created_user.id": `${req.user._id}` },
          softDeletePayload
        );
        if (resdata.matchedCount > 0) {
          await Categories.updateMany(
            { categories_id: req.params.id, isDeleted: { $ne: true } },
            softDeletePayload
          );
          res.json({ messagge: title + " moved to trash", variant: "info" });
        } else {
          res.status(403).json({
            message: { messagge: "You are not authorized, go away!", variant: "error" },
          });
        }
      } catch (err) {
        res.json({ messagge: "Error: " + err, variant: "error" });
      }
    } else {
      res.status(403).json({
        message: { messagge: "You are not authorized, go away!", variant: "error" },
      });
    }
  }

// restore a soft-deleted category
exports.restore = async (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "delete"] || isAdminOrManager(req)) {
      try {
        await Categories.findByIdAndUpdate(req.params.id, {
          $set: { isDeleted: false, deletedAt: null },
        });
        res.json({ messagge: title + " Restored", variant: "success" });
      } catch (err) {
        res.json({ messagge: "Error: " + err, variant: "error" });
      }
    } else {
      res.status(403).json({
        message: { messagge: "You are not authorized, go away!", variant: "error" },
      });
    }
  }

// permanently delete (only from trash)
exports.hardDelete = async (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "delete"] || isAdminOrManager(req)) {
      try {
        await Categories.findOneAndDelete({ _id: req.params.id, isDeleted: true });
        await Categories.deleteMany({ categories_id: req.params.id, isDeleted: true });
        res.json({ messagge: title + " Permanently Deleted", variant: "info" });
      } catch (err) {
        res.json({ messagge: "Error: " + err, variant: "error" });
      }
    } else {
      res.status(403).json({
        message: { messagge: "You are not authorized, go away!", variant: "error" },
      });
    }
  }

// update data by id
exports.update = (req, res) => {
    const rolesControl = req.user.role;
    if (rolesControl[roleTitle + "/id"] || isAdminOrManager(req)) {
      if(req.params.id===req.body.categories_id){
        return res.json({
          messagge: "Category cannot be same as its subcategory.",
          variant: "error",
        })
      }
      Categories.findByIdAndUpdate(req.params.id, req.body)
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
      Categories.findOneAndUpdate(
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

exports.getPublic = (req, res) => {
  if (req.params.id == "not") {
    Categories.find()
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
    Categories.find({ isActive: req.params.id })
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
}

exports.getAppCategories = async (req,res) =>{
  try{
    var appCategories = await Categories.find({showOnApp:true});
    return res.json(appCategories);
  }
  catch(err){
    res.json({
      messagge: "Error: " + err,
      variant: "error",
    })
  }
}
exports.getWebCategories = async (req,res) =>{
  try{
    var appCategories = await Categories.find({showOnWeb:true});
    return res.json(appCategories);
  }
  catch(err){
    res.json({
      messagge: "Error: " + err,
      variant: "error",
    })
  }
}

export default exports;